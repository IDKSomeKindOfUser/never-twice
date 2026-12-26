<h1 align="center"><img src="docs/title.svg" width="560" alt="Never Twice"></h1>

<h3 align="center"><a href="https://never-twice-blush.vercel.app">▶ Play it in your browser</a></h3>

<p align="center">three.js · English / Russian · about five minutes</p>

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## My portfolio, except it's a board game.

[![The box opens, the dice roll, the felt figure hops to Remotable and the camera dives in](docs/hero.webp)](https://never-twice-blush.vercel.app)

The full trailer, with sound:

https://github.com/user-attachments/assets/2f2bfff8-71fa-4682-8718-5e7f473c00be

You open the box, roll the dice and move a small knitted figure around the board. Each island you land on opens into its own little world. Three of them are apps I built and use myself:

- [Prepka](https://meal-prep-orpin-one.vercel.app) plans meals for the week.
- [Remotable](https://remotable-beta.vercel.app) looks for remote jobs.
- [Na sluh](https://na-sluh.vercel.app) picks a podcast while your hands are busy (in Russian).

The other five are about my stack, late nights with bugs, Bishkek, chores nobody has automated yet, and how to reach me. You can also pet the cat.

*In a hurry? Skip the dice and tap any island.*

The name is a rule I try to live by: the second time I do a boring thing, I start writing code.

<p align="center">
<img src="docs/1-board.webp" width="46%" alt="The felt board on a table, with the figure, the dice and the cat">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<img src="docs/2-remotable.webp" width="46%" alt="Remotable: the figure works from a boat on a felt sea">
</p>
<p align="center">
<img src="docs/3-prepka.webp" width="46%" alt="Prepka: the figure cooks next to a weekly menu">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<img src="docs/4-na-sluh.webp" width="46%" alt="Na sluh: the figure listens to podcasts by a radio">
</p>
<p align="center">
<img src="docs/5-night.webp" width="46%" alt="Night: a bug crawls across the laptop screen">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<img src="docs/6-cat.webp" width="46%" alt="A hand pets the cat">
</p>

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## Running it

You need Node.js.

```bash
npm install
node tools/game/build.mjs game
```

Then open `mockups/never-twice.html` in a browser. It works straight from disk, so there is no server to start. For hosting, `node tools/game/site.mjs` builds a split version into `dist/` that loads each world only when you're likely to need it.

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## What's inside

Plain JavaScript and [three.js](https://threejs.org), bundled with esbuild. The worlds are built in code, down to the stitches on the letters.

- `mockups/game/` is the game: the board, dice, cat, hands and all eight worlds.
- `mockups/islands/` has the shared materials and shapes, such as felt, wood and thread.
- `tools/game/` has the build script and the browser checks.

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## Credits

The cat is a modified version of [3d modelling my cat: Fripouille](https://sketchfab.com/3d-models/0ab14bf98e754f8d90fe1bf1c84ca66c) by guillaume.bolis. The hands are a modified version of [First Person hands rigged](https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db) by davidfischer. Both are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Furniture and textures come from [Poly Haven](https://polyhaven.com) (CC0). The music is by Kevin MacLeod, AurosonMusic, Lucien Kemper, Matthew C. Wright and Cael Forrest, also CC BY 4.0. Track names and links are in the credits inside the game. The trailer uses a shortened "Lobby Time" by Kevin MacLeod ([incompetech.com](https://incompetech.com)). The lettering is [Dela Gothic One](https://fonts.google.com/specimen/Dela+Gothic+One) ([OFL](https://openfontlicense.org)).

<details>
<summary>Sound credits</summary>

Sounds from Freesound, trimmed, CC BY 4.0: [calm seawaves](https://freesound.org/people/Eelke/sounds/462592/) by Eelke, [gentle breeze 3](https://freesound.org/people/DC2014/sounds/231406/) by DC2014, [Heartbeat](https://freesound.org/people/nhaudio/sounds/185067/) by nhaudio, [Buzzing fly](https://freesound.org/people/SpinOpel/sounds/817718/) by SpinOpel, [Fast Ticking Slowing Down](https://freesound.org/people/PatrickLieberkind/sounds/212971/) by PatrickLieberkind, [Tapping Wood 3](https://freesound.org/people/F.M.Audio/sounds/617054/) by F.M.Audio, [Wooden Door Knock](https://freesound.org/people/djmawson/sounds/622229/) by djmawson, [Astrarium_Metal_OneShot_012](https://freesound.org/people/AstrariumRecords/sounds/884876/) by AstrariumRecords, [Plastic Tap](https://freesound.org/people/Cpfcfan10/sounds/846553/) by Cpfcfan10, [Swoosh Long](https://freesound.org/people/AleXZavesa/sounds/854088/) by AleXZavesa, [SqueakyDoor 15](https://freesound.org/people/Department64/sounds/661760/) by Department64, [Cloth Rubbing 1](https://freesound.org/people/CUDenverSound/sounds/486924/) by CUDenverSound, [Cushion pat](https://freesound.org/people/DJ%20Burnham/sounds/76778/) by DJ Burnham. The other recordings are CC0.

</details>

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## License

The code is under the [MIT license](LICENSE). It doesn't cover the models, textures, music, sounds, font, pictures, videos or resume. Third-party work keeps the licenses listed above, and all rights to the rest are reserved.

<p align="center"><img src="docs/divider.svg" width="100%" alt=""></p>

## Contact

I'm Alisher, a full-stack developer. [Telegram](https://t.me/Akuma_ali) is the fastest way to reach me.
