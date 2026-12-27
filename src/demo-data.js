// All demo identities, dates and statistics are fictional.
export const authors = {
  orbit: { id:'orbit', handle:'orbitkid', initials:'OK', color:'#dfae58' },
  moss: { id:'moss', handle:'mossbyte', initials:'MB', color:'#8da889' },
  paper: { id:'paper', handle:'paperloop', initials:'PL', color:'#e6a5a0' },
  tiny: { id:'tiny', handle:'tinytinker', initials:'TT', color:'#9eb9e4' },
  dune: { id:'dune', handle:'dunescript', initials:'DS', color:'#cab0d7' },
  local: { id:'local', handle:'demo-maker', initials:'DM', color:'#f8c05a' }
};
export const utcDay = (date = new Date()) => date.toISOString().slice(0,10);
export const offsetDay = (days, date = new Date()) => utcDay(new Date(date.getTime() + days * 86400000));
export function dailyChallenge(date = new Date()) {
  const day = utcDay(date);
  return { id: day, date:day, number: Math.max(1, Math.floor((Date.parse(day) - Date.parse('2026-12-01')) / 86400000) + 1),
    title:'Make gravity weird.', description:'Build a tiny interactive experience where gravity doesn’t work the way you expect.', deadline: new Date(Date.parse(day) + 86400000).toISOString(), promptLimit:1500 };
}
export function demoProjects(date = new Date()) {
  const today = utcDay(date);
  return [
    {id:'gravity-switch',title:'Gravity Switch',description:'Flip the world and guide a little square to its goal.',authorId:'orbit',challengeId:today,kind:'gravity',tags:['game','physics'],likes:128,plays:612,age:18,trend:38},
    {id:'moon-garden',title:'Moon Garden',description:'Plant a miniature garden where everything floats.',authorId:'moss',challengeId:today,kind:'garden',tags:['relaxing','simulation'],likes:96,plays:405,age:37,trend:31},
    {id:'upside-down',title:'Upside Down',description:'A one-button challenge to bounce between two surfaces.',authorId:'paper',challengeId:today,kind:'bounce',tags:['game','arcade'],likes:74,plays:289,age:9,trend:29},
    {id:'orbital-toy',title:'Pocket Orbit',description:'Create little moons and watch them orbit.',authorId:'tiny',challengeId:today,kind:'orbit',tags:['simulation','space'],likes:41,plays:172,age:3,trend:41},
    {id:'color-sort',title:'Color Factory',description:'Sort tiny color blocks into their matching bins.',authorId:'dune',challengeId:offsetDay(-1,date),kind:'sort',tags:['puzzle','color'],likes:254,plays:1281,age:1440,trend:20},
    {id:'pixel-drift',title:'Pixel Drift',description:'A little star field you can steer and make your own.',authorId:'tiny',challengeId:offsetDay(-4,date),kind:'stars',tags:['art','space'],likes:392,plays:2013,age:5760,trend:11},
    {id:'tiny-garden',title:'A Tiny Garden',description:'Grow a forest, one click at a time.',authorId:'moss',challengeId:offsetDay(-6,date),kind:'garden',tags:['art','relaxing'],likes:318,plays:1452,age:8640,trend:8},
    {id:'past-demo',title:'Star Jar',description:'A sample past creation for the local demo profile.',authorId:'local',challengeId:offsetDay(-2,date),kind:'stars',tags:['art','space'],likes:21,plays:81,age:2880,trend:2}
  ];
}
