import SwiftUI
import Capacitor

@main
struct BlistrApp: App {
    @Environment(\.scenePhase) private var phase
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                // Keep the schedule out of the system's app switcher snapshot.
                .overlay {
                    if phase != .active {
                        ZStack {
                            Color(uiColor: .systemBackground).ignoresSafeArea()
                            Image("Splash")
                                .resizable()
                                .scaledToFill()
                                .ignoresSafeArea()
                                .accessibilityHidden(true)
                        }
                        .allowsHitTesting(false)
                    }
                }
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
