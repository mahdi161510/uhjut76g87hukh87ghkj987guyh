=====================================================
  AriaPlay Dedicated VPS Server (Windows EXE Package)
=====================================================

QUICK START (WINDOWS VPS / DESKTOP)
-----------------------------------
1. (First time only) Right-click "Open-Port-8080-Firewall.bat"
   and select "Run as administrator" so players can connect on TCP port 8080.
   Also allow TCP port 8080 in your VPS provider dashboard firewall.

2. (Optional) Open ".env" in Notepad to customize:
   - ADMIN_PASSWORD  (Default: Admin1234!)
   - PUBLIC_URL      (e.g. http://YOUR_VPS_IP:8080)
   - SMTP_*          (Real Email OTP via Gmail / custom SMTP)
   - SMS_PROVIDER    (kavenegar | smsir | ghasedak | webhook | dev)

3. Double-click "Start-AriaPlay-Server.bat" to launch the server.
   (Or run "AriaPlay-Server.exe" directly.)

4. Verify in your browser:
   http://127.0.0.1:8080/api/info

5. In the AriaPlay Launcher (AriaPlay.exe) -> VPS Settings, set:
   - Same PC:   http://127.0.0.1:8080
   - Friends:   http://YOUR_PUBLIC_VPS_IP:8080

Default Admin Account:
  Username: admin
  Password: Admin1234!

Keep this console window open while the server is running.
