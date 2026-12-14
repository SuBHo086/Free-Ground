; Builds Setup.exe for the Windows app. Build the app first: npx tauri build --no-bundle
#define AppName "Free Ground"
#define AppVersion "0.1.0"

[Setup]
AppId={{6B1F5A3E-4C0D-4B7E-9F55-3A7F0C2D8E11}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=SuBHo
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
OutputDir=..\release
OutputBaseFilename=FreeGround-{#AppVersion}-Setup
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\free-ground.exe
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64compatible

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\src-tauri\target\release\free-ground.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\free-ground.exe"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\free-ground.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\free-ground.exe"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent
