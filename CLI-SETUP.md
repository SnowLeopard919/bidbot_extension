# One CLI runner per Bidbot user

Install the Chrome extension 2.0 on each browser and pair the extensions to the correct user as usual. No CLI installation or login is needed on extension PCs.

On one Windows PC for each user, extract bidbot-runner-2.0.zip into a private folder. Install Node.js 22 or newer and the native Codex or Claude Code executable. Sign in once with codex login or claude auth login on that PC. Use a separate Windows account and CLI account per user.

In the dashboard, select Users → Manage CLI → Pair runner. Download the private pairing file once. Place bidbot-runner.json beside runner.mjs. Never share it or put it in the extension folder. Start Start-runner.cmd and keep it running. Refresh status under Manage CLI to check the available clients. If you lose the file, disconnect and pair again. Disconnect cancels pending jobs and revokes the pairing key.

Select CLI mode in AI settings, choose the provider and enable the tasks you want. The provider selection is shared across the workspace. Each user's extensions use their own runner and retain their assigned profile restrictions. No automatic API fallback. Keep the popup open during generation. Review drafts before use.

The runner polls the dashboard over HTTPS, runs up to three CLI jobs concurrently and sends back the text result. The extension retrieves its result and saves résumé JSON using the existing API. Jobs expire after three minutes. Expired records are purged on subsequent authenticated runner polls.