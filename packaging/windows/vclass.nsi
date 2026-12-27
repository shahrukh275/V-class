; V-Class per-user Windows installer.
; Build from the repository root after `dist/V-Class` has been assembled:
;   makensis /DAPP_VERSION=0.1.9 packaging\windows\vclass.nsi
; The installer needs no administrator rights and never deletes %USERPROFILE%\.vclass.

Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

!ifndef APP_VERSION
  !define APP_VERSION "0.1.9"
!endif

!define APP_NAME "V-Class"
!define APP_EXE "vclass-server.exe"
!define APP_REG "Software\Microsoft\Windows\CurrentVersion\Uninstall\V-Class"

!ifndef SOURCE
  !define SOURCE "../../dist/V-Class/*.*"
!endif
!ifndef OUTFILE
  !define OUTFILE "../../dist/V-Class-Setup-x64.exe"
!endif

Name "${APP_NAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\V-Class"
InstallDirRegKey HKCU "Software\V-Class" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "FileDescription" "${APP_NAME} classroom installer"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "V-Class contributors"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_PARAMETERS "--app"
!define MUI_FINISHPAGE_RUN_TEXT "Start V-Class"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "V-Class requires 64-bit Windows."
    Abort
  ${EndIf}
FunctionEnd

Section "V-Class" SecMain
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\V-Class" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APP_REG}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${APP_REG}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${APP_REG}" "Publisher" "V-Class contributors"
  WriteRegStr HKCU "${APP_REG}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${APP_REG}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${APP_REG}" "NoModify" 1
  WriteRegDWORD HKCU "${APP_REG}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\V-Class"
  CreateShortCut "$SMPROGRAMS\V-Class\V-Class.lnk" "$INSTDIR\${APP_EXE}" "--app" "$INSTDIR\${APP_EXE}" 0 SW_SHOWNORMAL
  CreateShortCut "$DESKTOP\V-Class.lnk" "$INSTDIR\${APP_EXE}" "--app" "$INSTDIR\${APP_EXE}" 0 SW_SHOWNORMAL
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\V-Class\V-Class.lnk"
  RMDir "$SMPROGRAMS\V-Class"
  Delete "$DESKTOP\V-Class.lnk"
  DeleteRegKey HKCU "${APP_REG}"
  DeleteRegKey HKCU "Software\V-Class"

  ; The classroom file lives in %USERPROFILE%\.vclass and is deliberately preserved.
  RMDir /r "$INSTDIR"
SectionEnd
