# Bidbot CLI mode for Windows and Chrome

1. Install Node.js 22 or newer and the native executable for Codex or Claude Code. On the development PC the installer also detects the dashboard's local Node.js 22.24.0 installation.
2. Sign in with your own account using `codex login` or `claude auth login`. API-key-only logins are rejected.
3. Extract the extension to a permanent folder. In chrome://extensions enable Developer mode and load that folder using Load unpacked. If updating in place, reload and approve the native messaging permission.
4. Open Bidbot → Connection → Local CLI setup. Copy the 32-letter ID. In PowerShell in the extracted folder run `.\install-cli.ps1` and paste that ID when prompted. The installer registers com.bidbot.cli for this Windows user and that Chrome ID only. It copies the host to %LOCALAPPDATA%\BidbotCLI. Repeat after moving the unpacked extension or updating the host.
5. Click Check CLI sign-in. The selected client must be signed in. The other client can be absent.
6. In the dashboard open AI settings → CLI · Local subscription. Choose a client and model, enter the résumé prompt and enable the desired tasks. Save settings. This selection applies to the whole workspace.
7. Keep the popup open during generation. Check the draft before using it.

Each generation uses the signed-in user's CLI allowance and may count toward extra usage according to the account's billing settings. The extension receives the prompt and application data, passes them to the local executable through stdin and saves the resulting résumé through the existing backend. No login tokens are sent to Bidbot. If the CLI is unavailable there is no automatic API fallback. The dashboard provider usage table tracks API calls only.

To revoke the bridge, remove the com.bidbot.cli registration under HKCU\Software\Google\Chrome\NativeMessagingHosts and the %LOCALAPPDATA%\BidbotCLI folder.
