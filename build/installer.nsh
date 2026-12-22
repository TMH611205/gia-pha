; Câu tiếng Việt cho bộ cài; electron-builder mới dịch có một câu nên phải ghi đè.
!pragma warning disable 6030
!macro customHeader
  LangString installing 1066 "Đang cài đặt, chờ vài giây…"
  LangString appClosing 1066 "Đang đóng ${PRODUCT_NAME}…"
  LangString appRunning 1066 "${PRODUCT_NAME} đang mở.$\r$\nBấm OK để đóng rồi cài tiếp."
  LangString areYouSureToUninstall 1066 "Gỡ ${PRODUCT_NAME} khỏi máy?$\r$\nDữ liệu gia phả trong máy vẫn được giữ lại."
  LangString decompressionFailed 1066 "Không giải nén được tệp. Hãy chạy lại bộ cài."
  LangString uninstallFailed 1066 "Không gỡ được bản cũ. Hãy khởi động lại máy rồi chạy lại bộ cài."
  LangString x64WinRequired 1066 "Phần mềm cần Windows 64-bit."
  LangString win7Required 1066 "Phần mềm cần Windows 10 trở lên."
!macroend

; Lúc dựng bản này, giờ UTC: năm, ngày thứ mấy trong năm, giờ, phút. Số lớn hơn là bản mới hơn.
!define /utcdate BUILD_STAMP "%y%j%H%M"

; Máy đã có đúng bản này hoặc bản mới hơn thì bấm vào tệp là mở luôn, khỏi cài lại.
!macro customInit
  ${IfNot} ${Silent}
  ${AndIfNot} ${isUpdated}
    ReadRegDWORD $0 HKCU "${INSTALL_REGISTRY_KEY}" BuildStamp
    ${If} $0 >= ${BUILD_STAMP}
    ${AndIf} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" ""
      !insertmacro quitSuccess
    ${EndIf}
  ${EndIf}
!macroend

!macro customInstall
  WriteRegDWORD HKCU "${INSTALL_REGISTRY_KEY}" BuildStamp ${BUILD_STAMP}
!macroend
