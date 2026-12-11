import SwiftUI
import AuthenticationServices
import CryptoKit
import Security

private let backendURL = URL(string: "https://YOUR-SAMPLE-BACKEND.example")!
private let callbackScheme = "smartbook-ios-native-sample"
private enum SampleError: LocalizedError {case message(String); var errorDescription:String? {if case .message(let text)=self{return text};return nil}}
private enum Vault {
 static func save(_ key:String,_ value:Data)throws {delete(key);let query:[String:Any]=[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.smartbook.samples.ios",kSecAttrAccount as String:key,kSecValueData as String:value,kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly];guard SecItemAdd(query as CFDictionary,nil)==errSecSuccess else{throw SampleError.message("Keychain write failed")}}
 static func load(_ key:String)->Data? {let query:[String:Any]=[kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.smartbook.samples.ios",kSecAttrAccount as String:key,kSecReturnData as String:true,kSecMatchLimit as String:kSecMatchLimitOne];var data:CFTypeRef?;guard SecItemCopyMatching(query as CFDictionary,&data)==errSecSuccess else{return nil};return data as? Data}
 static func delete(_ key:String){SecItemDelete([kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.smartbook.samples.ios",kSecAttrAccount as String:key] as CFDictionary)}
}
private func base64url(_ data:Data)->String {data.base64EncodedString().replacingOccurrences(of:"+",with:"-").replacingOccurrences(of:"/",with:"_").replacingOccurrences(of:"=",with:"")}
@MainActor final class SampleModel:NSObject,ObservableObject,ASWebAuthenticationPresentationContextProviding {
 @Published var user=""
 @Published var status=""
 @Published var error=""
 @Published var busy=false
 @Published var qr:UIImage?
 @Published var paymentID=""
 @Published var checkoutURL:URL?
 private var browser:ASWebAuthenticationSession?,completing=false
 func presentationAnchor(for session:ASWebAuthenticationSession)->ASPresentationAnchor {UIApplication.shared.connectedScenes.compactMap{$0 as? UIWindowScene}.flatMap{$0.windows}.first{$0.isKeyWindow} ?? ASPresentationAnchor()}
 private func api(_ path:String,_ body:[String:String]?=nil,authenticated:Bool=false)async throws->[String:Any] {
  guard backendURL.scheme=="https",let url=URL(string:path,relativeTo:backendURL) else{throw SampleError.message("Configure an HTTPS backend")};var request=URLRequest(url:url);request.timeoutInterval=10;request.httpMethod=body==nil ? "GET":"POST";request.setValue("application/json",forHTTPHeaderField:"Content-Type");request.cachePolicy = .reloadIgnoringLocalCacheData
  if let body {request.httpBody=try JSONSerialization.data(withJSONObject:body)}
  if authenticated,let data=Vault.load("session"),let token=String(data:data,encoding:.utf8){request.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")}
  let (data,response)=try await URLSession.shared.data(for:request);guard let http=response as? HTTPURLResponse,let result=try JSONSerialization.jsonObject(with:data) as? [String:Any] else{throw SampleError.message("Invalid backend response")}
  guard (200..<300).contains(http.statusCode) else{if http.statusCode==401{Vault.delete("session");user=""};throw SampleError.message(result["error"] as? String ?? "Request failed")};return result
 }
 func restore()async{guard Vault.load("session") != nil else{return};do{let result=try await api("/api/me",authenticated:true);let info=result["user"] as? [String:Any];user=info?["name"] as? String ?? info?["sub"] as? String ?? "Smartbook user"}catch{self.error=error.localizedDescription}}
 func login()async {busy=true;error="";defer{busy=false};do{var bytes=[UInt8](repeating:0,count:32);guard SecRandomCopyBytes(kSecRandomDefault,bytes.count,&bytes)==errSecSuccess else{throw SampleError.message("Secure random generation failed")};let verifier=base64url(Data(bytes)),challenge=base64url(Data(SHA256.hash(data:Data(verifier.utf8))));let start=try await api("/mobile/start",["code_challenge":challenge]);guard let id=start["request_id"] as? String,let text=start["login_url"] as? String,let url=URL(string:text),url.scheme==backendURL.scheme,url.host==backendURL.host,url.port==backendURL.port,url.path=="/mobile/login" else{throw SampleError.message("Unexpected login URL")};try Vault.save("flow",JSONSerialization.data(withJSONObject:["request_id":id,"verifier":verifier]));browser=ASWebAuthenticationSession(url:url,callbackURLScheme:callbackScheme){[weak self] url,error in Task{@MainActor in if let url{await self?.complete(url)}else if let error{self?.error=error.localizedDescription}}};browser?.presentationContextProvider=self;guard browser?.start()==true else{throw SampleError.message("Could not open authentication browser")}}catch{self.error=error.localizedDescription}}
 func complete(_ url:URL)async {guard !completing else{return};completing=true;defer{completing=false};do{guard url.scheme==callbackScheme,url.host=="auth",url.path=="/complete",let flowData=Vault.load("flow"),let flow=try JSONSerialization.jsonObject(with:flowData) as? [String:String],URLComponents(url:url,resolvingAgainstBaseURL:false)?.queryItems?.first(where:{$0.name=="handoff"})?.value==flow["request_id"] else{throw SampleError.message("Login handoff mismatch")};let result=try await api("/mobile/complete",flow);guard let token=result["session_token"] as? String else{throw SampleError.message("Session missing")};try Vault.save("session",Data(token.utf8));Vault.delete("flow");await restore()}catch{self.error=error.localizedDescription}}
 func checkout()async {busy=true;error="";defer{busy=false};do{apply(try await api("/api/checkout",[:],authenticated:true))}catch{self.error=error.localizedDescription}}
 func refresh()async {do{apply(try await api("/api/payments/"+paymentID,authenticated:true))}catch{self.error=error.localizedDescription}}
 private func apply(_ payment:[String:Any]){paymentID=payment["payment_id"] as? String ?? "";status=(payment["mode"] as? String ?? "")+" · "+(payment["status"] as? String ?? "");if let text=payment["qr_data_url"] as? String,text.hasPrefix("data:image/png;base64,"),let data=Data(base64Encoded:String(text.dropFirst(22))){qr=UIImage(data:data)};if let text=payment["app_url"] as? String,text.hasPrefix("sbapp://service/auth-service/"){checkoutURL=URL(string:text)}}
 func logout()async {do{_ = try await api("/api/logout",[:],authenticated:true);Vault.delete("session");user="";paymentID="";qr=nil}catch{self.error=error.localizedDescription}}
}
@main struct SmartbookSampleApp:App {
 @StateObject private var model=SampleModel()
 var body:some Scene {WindowGroup{ScrollView{VStack(alignment:.leading,spacing:20){Text("Smartbook + SmarteePay").font(.largeTitle);Text("Credentials stay on your backend.");if !model.error.isEmpty{Text(model.error).foregroundStyle(.red)};if model.user.isEmpty{Button("Login with Smartbook"){Task{await model.login()}}}else{Text("Signed in: "+model.user);Button("Pay LKR 10.00 with SmarteePay"){Task{await model.checkout()}};Button("Sign out"){Task{await model.logout()}}};if !model.paymentID.isEmpty{Text(model.status);if let qr=model.qr{Image(uiImage:qr).resizable().scaledToFit().frame(maxWidth:280)};if let url=model.checkoutURL{Link("Approve in Smartbook",destination:url)};Button("Refresh payment status"){Task{await model.refresh()}}}}.padding(28).disabled(model.busy)}.task{await model.restore()}.onOpenURL{url in Task{await model.complete(url)}}}}
}
