const mk = type => (name, details, state, url) => ({ type, name, details, state, url: url || '' });
const g = mk('playing');
const watch = mk('watching');
const listen = mk('listening');
const comp = mk('competing');
const live = mk('streaming');

module.exports = {
  games: {
    label: 'Games',
    items: [
      g('Minecraft', 'Exploring the Overworld', 'Survival Mode'),
      g('Fortnite', 'In the Battle Bus', 'Squads | 1 of 4'),
      g('Valorant', 'Competitive', 'Attacking | 7 - 5'),
      g('League of Legends', 'Summoner\'s Rift', 'In Game'),
      g('Counter-Strike 2', 'Competitive', 'Dust II | 9 - 7'),
      g('Apex Legends', 'Battle Royale', 'Squad Alive'),
      g('Roblox', 'Playing a Game', 'Obby Adventure'),
      g('Grand Theft Auto V', 'Los Santos', 'Freemode'),
      g('Grand Theft Auto VI', 'Exploring Vice City', 'Story Mode | Chapter 1'),
      g('Genshin Impact', 'Exploring Teyvat', 'Adventure Rank 60'),
      g('Elden Ring', 'The Lands Between', 'Fighting a Boss'),
      g('Call of Duty', 'Multiplayer', 'Team Deathmatch'),
      g('Overwatch 2', 'Competitive', 'Escort Map'),
      g('Rocket League', 'Ranked Doubles', 'Overtime'),
      g('Among Us', 'In Lobby', 'Waiting for players'),
      g('Rust', 'Surviving', 'Raid Defense'),
      g('Dota 2', 'Ranked Match', 'Mid Lane'),
      g('Cyberpunk 2077', 'Night City', 'Side Job'),
      g('The Witcher 3', 'The Continent', 'Hunting a Monster'),
      g('Red Dead Redemption 2', 'Online', 'Free Roam'),
      g('Hollow Knight', 'Hallownest', 'Boss Fight'),
      g('Stardew Valley', 'Pelican Town', 'Year 2 | Summer'),
      g('Terraria', 'Mining', 'Hardmode'),
      g('Free Fire', 'Battle Royale', 'Ranked'),
      g('PUBG Mobile', 'Classic', 'Erangel'),
    ],
  },
  apps: {
    label: 'Apps',
    items: [
      g('Visual Studio Code', 'Editing index.js', 'Workspace: my-project'),
      g('Claude', 'Working on a prompt', 'New conversation'),
      g('ChatGPT', 'Having a conversation', 'Thinking'),
      g('Figma', 'Designing a layout', 'Mobile App UI'),
      g('Adobe Photoshop', 'Editing an image', 'Layer 12'),
      g('Adobe Premiere Pro', 'Editing a video', 'Timeline 01'),
      g('After Effects', 'Animating', 'Composition 1'),
      g('Blender', 'Modeling', 'Render in progress'),
      g('Unity', 'Building a game', 'Scene: Main'),
      g('Android Studio', 'Debugging', 'MainActivity.kt'),
      g('Terminal', 'Running scripts', 'bash'),
      g('Notion', 'Writing notes', 'Project Plan'),
      g('Microsoft Excel', 'Working on a sheet', 'Budget 2026'),
      g('Microsoft Word', 'Writing a document', 'Draft 1'),
      g('Google Chrome', 'Browsing', 'Research'),
      g('Firefox', 'Browsing', 'Reading docs'),
      g('OBS Studio', 'Recording', 'Scene 1'),
      g('Telegram', 'Chatting', 'Online'),
      g('WhatsApp', 'Messaging', 'Online'),
    ],
  },
  media: {
    label: 'Media and Live',
    items: [
      listen('Spotify', 'Song Title', 'Artist Name'),
      listen('YouTube Music', 'Song Title', 'Artist Name'),
      listen('Apple Music', 'Song Title', 'Artist Name'),
      listen('SoundCloud', 'Track Title', 'Artist Name'),
      listen('Podcasts', 'Episode Title', 'Show Name'),
      watch('Netflix', 'Series Title', 'Season 1 | Episode 1'),
      watch('YouTube', 'Video Title', 'Channel Name'),
      watch('Twitch', 'Stream Title', 'Streamer Name'),
      watch('Crunchyroll', 'Anime Title', 'Episode 1'),
      watch('Disney Plus', 'Movie Title', 'Playing'),
      watch('Prime Video', 'Series Title', 'Episode 1'),
      watch('Anime Marathon', 'Binge Watching', 'Do not disturb'),
      comp('Ranked Match', 'Climbing the ladder', 'Diamond Division'),
      comp('Tournament Finals', 'Grand Final', 'Best of 5'),
      live('Live on Twitch', 'Chatting with viewers', 'Come hang out', 'https://twitch.tv/discord'),
      live('Live on YouTube', 'Streaming now', 'Join the stream', 'https://www.youtube.com/'),
    ],
  },
};

// website used for a fallback icon when Discord has no matching app
const DOMAINS = {
  'Grand Theft Auto VI': 'rockstargames.com', 'Free Fire': 'ff.garena.com', 'Roblox': 'roblox.com',
  'Claude': 'claude.ai', 'ChatGPT': 'chatgpt.com', 'Figma': 'figma.com',
  'Adobe Photoshop': 'adobe.com', 'Adobe Premiere Pro': 'adobe.com', 'After Effects': 'adobe.com',
  'Blender': 'blender.org', 'Unity': 'unity.com', 'Android Studio': 'developer.android.com',
  'Notion': 'notion.so', 'Microsoft Excel': 'microsoft.com', 'Microsoft Word': 'microsoft.com',
  'Google Chrome': 'google.com', 'Firefox': 'mozilla.org', 'OBS Studio': 'obsproject.com',
  'Telegram': 'telegram.org', 'WhatsApp': 'whatsapp.com', 'Visual Studio Code': 'code.visualstudio.com',
  'Spotify': 'spotify.com', 'YouTube Music': 'music.youtube.com', 'Apple Music': 'music.apple.com',
  'SoundCloud': 'soundcloud.com', 'Podcasts': 'podcasts.apple.com', 'Netflix': 'netflix.com',
  'YouTube': 'youtube.com', 'Twitch': 'twitch.tv', 'Crunchyroll': 'crunchyroll.com',
  'Disney Plus': 'disneyplus.com', 'Prime Video': 'primevideo.com',
  'Live on Twitch': 'twitch.tv', 'Live on YouTube': 'youtube.com',
};
for (const cat of Object.values(module.exports)) {
  for (const p of cat.items) p.domain = DOMAINS[p.name] || '';
}
