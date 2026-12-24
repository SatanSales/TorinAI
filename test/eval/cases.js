// The fixed cases of the benchmark, written before any code was changed for them. DEV may be looked at while building; HELD is the set that is
// reported and must not be used to tune anything. want: what has to be opened, in this order ("search:" for a web search). rest: something is left
// for the AI to answer, so the app must say so and not drop it.
const APPS = ['Spotify', 'Notepad', 'Notepad++', 'Discord', 'Google Chrome', 'Calculator', 'Steam', 'Paint', 'Visual Studio Code', 'Microsoft Edge', 'Settings', 'Word', 'Excel', 'Slack', 'OBS Studio', 'Snipping Tool'];
const FOLDERS = ['Documents/School', 'Documents/Taxes', 'Downloads', 'Pictures/Vacation'], FILES = ['Documents/School/History essay.docx', 'Documents/Budget.xlsx', 'Documents/Resume.pdf'];
const DEV = [
  ['open notepad, then search the web for cheap flights, then open spotify', ['Notepad', 'search:cheap flights', 'Spotify']],
  ['open spotify and discord and then search for elden ring builds', ['Spotify', 'Discord', 'search:elden ring builds']],
  ['open calculator, open notepad and open paint', ['Calculator', 'Notepad', 'Paint']],
  ['search for pasta recipes, then open notepad, then open youtube', ['search:pasta recipes', 'Notepad', 'youtube']],
  ['can you open steam, then discord, then look up rocket league ranks', ['Steam', 'Discord', 'search:rocket league ranks']],
  ['open my school folder, then the history essay, then search the web for citation styles', ['School', 'History essay', 'search:citation styles']],
  ['google weather in austin, open excel, and then open my budget file', ['search:weather in austin', 'Excel', 'Budget']],
  ['open word and excel and slack and spotify', ['Word', 'Excel', 'Slack', 'Spotify']],
  ['launch obs studio, start discord, search for stream overlays and open youtube', ['OBS Studio', 'Discord', 'search:stream overlays', 'youtube']],
  ['open notepad, search for haiku examples, and then write me a haiku', ['Notepad', 'search:haiku examples'], { rest: true }],
];
const HELD = [
  ['open discord, search for minecraft servers, then open steam', ['Discord', 'search:minecraft servers', 'Steam']],
  ['please open chrome, then gmail, then notepad', ['Google Chrome', 'gmail', 'Notepad']],
  ['search the web for used bikes, open calculator, then open my budget file', ['search:used bikes', 'Calculator', 'Budget']],
  ['open paint and then look up pixel art palettes and then open spotify', ['Paint', 'search:pixel art palettes', 'Spotify']],
  ['launch visual studio code, open github, and open spotify', ['Visual Studio Code', 'github', 'Spotify']],
  ['open the taxes folder, open excel, search for tax deadlines, then open calculator', ['Taxes', 'Excel', 'search:tax deadlines', 'Calculator']],
  ['look up bread and butter pudding, then open notepad, then open youtube', ['search:bread and butter pudding', 'Notepad', 'youtube']],
  ['open slack. then open word. then search for meeting agenda templates.', ['Slack', 'Word', 'search:meeting agenda templates']],
  ['hey torin, open steam and discord, then google best co-op games', ['Steam', 'Discord', 'search:best co-op games']],
  ['open youtube, netflix and twitch, then search for popcorn recipes', ['youtube', 'netflix', 'twitch', 'search:popcorn recipes']],
  ['could you open my resume, then open word, and then search for cover letter examples', ['Resume', 'Word', 'search:cover letter examples']],
  ['google flights to denver, then google hotels in denver, then open my vacation folder', ['search:flights to denver', 'search:hotels in denver', 'Vacation']],
  ['open the snipping tool, then paint, then settings, then calculator, then notepad', ['Snipping Tool', 'Paint', 'Settings', 'Calculator', 'Notepad']],
  ['open spotify, search for lofi playlists, and tell me why lofi helps people focus', ['Spotify', 'search:lofi playlists'], { rest: true }],
  ['open edge, then search for train times, but do not open discord', ['Microsoft Edge', 'search:train times']],
];
// nothing may be opened or searched
const QUIET = ['how do I open notepad and then search for a word in it?', 'do not open spotify, discord or steam', 'my friend told me to open discord, then steam, then crash', 'why does windows search for updates and then open edge?', 'explain what happens when I open an app, search for a file and close it',
  'the shop will open, then close, then open again', 'write a story where a boy opens a door, looks up and finds a dragon', 'what is the best way to search for flights and then open a spreadsheet?'];
// one step cannot be done: the others still have to be, and the answer has to say which one was not
const BROKEN = [
  { text: 'open notepad, then open zorblax, then open spotify', want: ['Notepad', 'Spotify'], names: /zorblax/i },
  { text: 'open spotify, then open steam, then open paint', fails: 'Steam', want: ['Spotify', 'Paint'], names: /steam/i, honest: true },
  { text: 'open calculator, search for cats, then open quibblenote', want: ['Calculator', 'search:cats'], names: /quibblenote/i },
  { text: 'open discord, then open excel, then search for bar charts', fails: 'Excel', want: ['Discord', 'search:bar charts'], names: /excel/i, honest: true },
];
module.exports = { APPS, FOLDERS, FILES, DEV, HELD, QUIET, BROKEN };
