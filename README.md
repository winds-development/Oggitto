# Custom RPC Bot

Discord bot that lets each user link their own account and broadcast custom Rich Presence from a control panel. Prefix commands (default ">") and slash commands both work.

## Commands
rpc, link, status, badge, quests, presets, custom, profiles, start, stop, unlink, help
Example: >rpc or /rpc

## Discord Developer Portal
1. Create an application, add a Bot, copy the bot token.
2. Bot tab: enable MESSAGE CONTENT INTENT (needed for the > prefix).
3. Invite with scopes: bot and applications.commands. Permissions: Send Messages, Embed Links, Read Message History.

## Deploy on Render
1. Push this folder to a GitHub repository.
2. Render: New, Web Service, connect the repo.
3. Build command: npm install | Start command: node index.js
4. Add the environment variables below, then deploy.

## Environment variables
BOT_TOKEN          required   your bot token
ENCRYPTION_KEY     required   any long random string (32+ chars). Never change it later or linked tokens become unreadable
UPSTASH_REDIS_REST_URL    recommended  from your Upstash Redis database (REST API section)
UPSTASH_REDIS_REST_TOKEN  recommended  from the same section. Without a database, links are lost whenever Render restarts
MONGO_URI          optional   alternative to Upstash (MongoDB Atlas). Upstash is used first if both are set
DEFAULT_APP_ID     optional   an Application ID from your own developer portal app. Used for artwork and buttons when the user does not enter one
ALLOWED_USER_IDS   optional   comma separated user IDs allowed to link. Empty means anyone
ALLOWED_GUILD_ID   optional   only members of this server can use the bot (default is already set)
ALLOWED_ROLE_ID    optional   and they must hold this role (default is already set). The bot must be added to that server.
PREFIX             optional   defaults to >
SUPPORT_URL        optional   support link on the help message, defaults to https://dc.gg/winds.dev
HOME_EMOJI         optional   emoji beside MAIN FEATURES in help, defaults to <:kuro_shy:1582463158310670436>
BULLET_EMOJI       optional   custom emoji used for bullet points, defaults to <:deeporangebullet:1582370678965796978>
NODE_VERSION       optional   set to 20 on Render

Render free web services sleep after 15 minutes without traffic. The bot pings its own public URL every 10 minutes to stay awake.
