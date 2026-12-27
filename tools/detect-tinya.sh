#!/bin/sh
# Read-only detection of a SnowSky TINY A / TINY B on macOS.
# Uses only built-in macOS tools. No administrator rights or writes.

set -u

USB_DUMP="$(mktemp /tmp/snowsky-usb.XXXXXX)"
AUDIO_DUMP="$(mktemp /tmp/snowsky-audio.XXXXXX)"
trap 'rm -f "$USB_DUMP" "$AUDIO_DUMP"' EXIT

/usr/sbin/ioreg -r -c IOUSBHostDevice -d 0 -l -w 0 >"$USB_DUMP" 2>/dev/null || true
/usr/sbin/system_profiler SPAudioDataType >"$AUDIO_DUMP" 2>/dev/null || true

if ! grep -q 'SNOWSKY TINY [AB]' "$USB_DUMP" && ! grep -q 'SNOWSKY TINY [AB]' "$AUDIO_DUMP"; then
  echo "No SnowSky TINY A/B found."
  exit 1
fi

echo "SnowSky TINY detected."
echo
echo "CoreAudio:"
awk '
  /^        SNOWSKY TINY [AB]:/ {
    found=1; name=$0; sub(/^[ \t]+/, "", name); sub(/:$/, "", name); print "  " name; next
  }
  found && /^        [^ ].*:$/ { found=0 }
  found && /^          (Default Output Device|Default System Output Device|Manufacturer|Transport|Output Channels|Current SampleRate):/ {
    line=$0; sub(/^[ \t]+/, "", line); print "  " line
  }
' "$AUDIO_DUMP"

echo
echo "USB / HID:"
awk '
  /^[| +-]*o SNOWSKY TINY [AB]@/ {
    found=1; line=$0; sub(/^.*o /, "", line); sub(/@.*/, "", line); print "  device: " line; next
  }
  found && /"idVendor" =/ && !seen_vendor { seen_vendor=1; line=$0; sub(/^.*= /, "", line); print "  vendorId: " line " (0x" sprintf("%04x", line) ")" }
  found && /"idProduct" =/ && !seen_product { seen_product=1; line=$0; sub(/^.*= /, "", line); print "  productId: " line " (0x" sprintf("%04x", line) ")" }
  found && /"bcdDevice" =/ && !seen_bcd { seen_bcd=1; line=$0; sub(/^.*= /, "", line); print "  bcdDevice: " line }
  found && /"USB Serial Number" =/ && !seen_serial { seen_serial=1; line=$0; sub(/^.*= /, "", line); gsub(/"/, "", line); print "  serial: " line }
  found && /"kUSBProductString" =/ && !seen_product_string { seen_product_string=1; line=$0; sub(/^.*= /, "", line); gsub(/"/, "", line); print "  product: " line }
  found && /"kUSBVendorString" =/ && !seen_vendor_string { seen_vendor_string=1; line=$0; sub(/^.*= /, "", line); gsub(/"/, "", line); print "  manufacturer: " line }
' "$USB_DUMP"

if command -v hidutil >/dev/null 2>&1; then
  HID_LINE="$(/usr/bin/hidutil list 2>/dev/null | awk '$1 == "0x2972" && ($2 == "0x147" || $2 == "0x148") { print }' || true)"
  if [ -n "$HID_LINE" ]; then
    echo
    echo "IOHID:"
    printf '%s\n' "$HID_LINE" | sed 's/^/  /'
  fi
fi

echo
echo "Runtime requirements:"
echo "  - desktop Chrome/Edge on macOS (WebHID), over HTTPS or http://localhost"
echo "  - USB connection; TINY A/B have no documented Bluetooth control channel"
