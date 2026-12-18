import UIKit
import Capacitor

class FlatMatchViewController: CAPBridgeViewController {
    static let paper = UIColor(named: "FlatMatchPaper") ?? .white

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView = webView else { return }

        // Non-opaque so the launch-screen paper stays visible until the page paints, instead of WebKit's white base.
        webView.isOpaque = false
        webView.backgroundColor = Self.paper
        webView.scrollView.backgroundColor = Self.paper

        // Long-press link previews are Safari chrome with no Android equivalent. Overrides ios.allowsLinkPreview.
        webView.allowsLinkPreview = false
    }
}
