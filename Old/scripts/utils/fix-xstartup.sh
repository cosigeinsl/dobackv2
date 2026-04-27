#!/bin/bash
# Script para corregir xstartup en el servidor

su - doback -c 'cat > ~/.vnc/xstartup << "XEOF"
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
x-terminal-emulator -geometry 80x24+10+10 -ls -title "$VNCDESKTOP Desktop" &
x-window-manager &
startxfce4 &
XEOF
chmod +x ~/.vnc/xstartup
echo "Archivo xstartup creado"
ls -la ~/.vnc/xstartup'

