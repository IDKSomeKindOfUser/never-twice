# Never Twice

My portfolio, except it's a board game. It runs in the browser and takes about five minutes.

![The board on a table, with a cat watching from the far side](docs/board.jpg)

You open the box, roll the dice and move a small knitted figure around the board. Each island you land on opens into its own little world. Three of them are apps I built and use myself:

- [Prepka](https://meal-prep-orpin-one.vercel.app) plans meals for the week.
- [Remotable](https://remotable-beta.vercel.app) looks for remote jobs.
- [Na sluh](https://na-sluh.vercel.app) picks a podcast while your hands are busy (in Russian).

The other five are about my stack, late nights with bugs, Bishkek, chores nobody has automated yet, and how to reach me. If you're in a hurry, skip the dice and tap any island. You can also pet the cat.

The name is a rule I try to live by: the second time I do a boring thing, I start writing code.

![The Night island: the figure shines a flashlight at bugs on a laptop screen](docs/night.jpg)

## Status

Still in progress. All eight islands are playable in English and Russian, on desktop and on a phone. There is no public link yet, and the only sound so far is the music. Next up are sound effects, then a proper site around the game.

## Running it

You need Node.js.

```bash
npm install
node tools/game/build.mjs game
```

Then open `mockups/never-twice.html` in a browser. It works straight from disk, so there is no server to start.

## What's inside

Plain JavaScript and [three.js](https://threejs.org), bundled with esbuild. The worlds are built in code, down to the stitches on the letters.

- `mockups/game/` is the game: the board, dice, cat, hands and all eight worlds.
- `mockups/islands/` has the shared materials and shapes, such as felt, wood and thread.
- `tools/game/` has the build script and the browser checks.

## Credits

The cat is a modified version of [3d modelling my cat: Fripouille](https://sketchfab.com/3d-models/0ab14bf98e754f8d90fe1bf1c84ca66c) by guillaume.bolis. The hands are a modified version of [First Person hands rigged](https://sketchfab.com/3d-models/first-person-hands-rigged-547a45535f0c4fe787948f7a7a6a88db) by davidfischer. Both are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Furniture and textures come from [Poly Haven](https://polyhaven.com) (CC0). The music is by Kevin MacLeod, AurosonMusic, Lucien Kemper, Matthew C. Wright and Cael Forrest, also CC BY 4.0. Track names and links are in the credits inside the game.

## Contact

I'm Alisher, a full-stack developer. [Telegram](https://t.me/Akuma_ali) is the fastest way to reach me.
