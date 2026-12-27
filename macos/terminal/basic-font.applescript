use framework "AppKit"
use scripting additions

set fontName to "MesloLGSNFM-Regular"
set fontSize to 13

if (current application's NSFont's fontWithName:fontName |size|:fontSize) is missing value then
    error "MesloLGS Nerd Font Mono が見つかりません。brew install --cask font-meslo-lg-nerd-font でインストールしてください。"
end if

tell application "Terminal"
    tell settings set "Basic"
        set font name to fontName
        set font size to fontSize
        return {font name, font size}
    end tell
end tell
