// swift-tools-version: 5.9
// The swift-tools-version declares the minimum version of Swift required to
// build this package.
import PackageDescription

let package = Package(
    name: "mobile_observability",
    platforms: [
        .iOS("13.0")
    ],
    products: [
        .library(name: "mobile-observability", targets: ["mobile_observability"])
    ],
    dependencies: [
        .package(name: "FlutterFramework", path: "../FlutterFramework")
    ],
    targets: [
        .target(
            name: "MOBSSignalHandler"
        ),
        .target(
            name: "mobile_observability",
            dependencies: [
                .product(name: "FlutterFramework", package: "FlutterFramework"),
                .target(name: "MOBSSignalHandler"),
            ]
        )
    ]
)
