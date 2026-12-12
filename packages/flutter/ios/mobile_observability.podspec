#
# To learn more about a Podspec see http://guides.cocoapods.org/syntax/podspec.html
#
Pod::Spec.new do |s|
  s.name             = 'mobile_observability'
  s.version          = '0.1.0'
  s.summary          = 'Crash reporting, performance and network monitoring for Flutter apps.'
  s.description      = <<-DESC
Crash reporting, error grouping, startup/screen performance and network
monitoring for Flutter apps, powered by the mobile-observability platform.
                       DESC
  s.homepage         = 'https://github.com/emmadal/mobile-observability'
  s.license          = { :type => 'MIT', :file => '../LICENSE' }
  s.author           = { 'mobile-observability' => 'https://github.com/emmadal' }
  s.source           = { :path => '.' }
  s.source_files     = 'mobile_observability/**/*.{h,c,m,swift}'
  s.dependency 'Flutter'
  s.platform         = :ios, '13.0'
  s.ios.deployment_target = '13.0'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'EXCLUDED_ARCHS[sdk=iphonesimulator*]' => 'i386' }
  s.swift_version    = '5.9'
end
