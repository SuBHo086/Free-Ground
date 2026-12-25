; Builds Setup.exe for the Windows app. Build the app first: npx tauri build --no-bundle
#define AppName "Free Ground"
#define AppVersion "0.3.0"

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
; Free Ground keeps running near the clock (for Ctrl+Alt+F). Close it before installing over it, and do not ask
; about an existing folder: installing over an older copy is the normal update.
; Windows' own "close running apps" step cannot close it (it hides near the clock instead), so PrepareToInstall stops it.
CloseApplications=no
DirExistsWarning=no

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "..\src-tauri\target\release\free-ground.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; AppUserModelID must match APP_ID in src-tauri/src/lib.rs, or Windows shows no notifications.
Name: "{group}\{#AppName}"; Filename: "{app}\free-ground.exe"; AppUserModelID: "com.freeground.app"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\free-ground.exe"; AppUserModelID: "com.freeground.app"; Tasks: desktopicon

[Run]
Filename: "{app}\free-ground.exe"; Description: "Open {#AppName}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
; Stop the copy running near the clock first, or Windows keeps its file and the folder stays behind.
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM free-ground.exe"; Flags: runhidden; RunOnceId: "StopFreeGround"

[UninstallDelete]
; Everything the app left: its folder, and its web storage (settings, caches) under the user's local app data.
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{localappdata}\com.freeground.app"

[Registry]
; "Start with Windows" (set from the app's tray menu) is removed with the app.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: none; ValueName: "Free Ground"; Flags: uninsdeletevalue dontcreatekey
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"; ValueType: none; ValueName: "Free Ground"; Flags: uninsdeletevalue dontcreatekey

[Code]
// Installing over a running copy: stop it so its file can be replaced before any file is copied.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var Code: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM free-ground.exe', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Sleep(800); // let Windows release the program file
  Result := '';
end;
