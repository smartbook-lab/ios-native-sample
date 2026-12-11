# iOS native / SwiftUI setup

Start with [clone-to-run setup](SETUP.md) for installation, app registration and .env values.

AuthenticationServices, CryptoKit and Keychain with a server SDK backend.

```sh
# Install XcodeGen using your approved development tooling, then:
xcodegen generate
open SmartbookNativeSample.xcodeproj
# Set backendURL in Sources/SmartbookSampleApp.swift to your HTTPS backend.
# Start that configured backend separately:
npm start
```

The SwiftUI app opens ASWebAuthenticationSession for login. CryptoKit computes the device S256 challenge; SecRandomCopyBytes supplies verifier entropy. Keychain stores the session and pending flow using kSecAttrAccessibleWhenUnlockedThisDeviceOnly. The callback scheme, host, path and handoff ID are checked before session redemption. No app secret is included in the iOS target.

Set MOBILE_RETURN_URI=smartbook-ios-native-sample://auth/complete on the backend. project.yml targets iOS 16+ and generates a native Xcode project with XcodeGen; configure your signing team and bundle ID in Xcode. Info.plist registers only the sample callback scheme and Smartbook query scheme; no arbitrary ATS exception is added. For release, configure owned Universal Links, associated domains and apple-app-site-association, then test real devices, biometric/Keychain policy, cold starts, cancellation and reinstallation behavior. Swift type-checking is useful but does not replace an installed-app test.
