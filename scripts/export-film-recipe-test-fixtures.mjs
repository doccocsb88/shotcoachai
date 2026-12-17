import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadTsModule(relPath, mocks = {}) {
  const absPath = path.join(ROOT_DIR, relPath);
  const source = fs.readFileSync(absPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true
    },
    fileName: absPath
  });

  const mod = new Module(absPath);
  mod.filename = absPath;
  const origRequire = Module.createRequire(absPath);
  mod.require = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    if (/\.(webp|png|jpe?g|gif|svg)$/i.test(id)) {
      return 0;
    }
    return origRequire(id);
  };
  mod._compile(transpiled.outputText, absPath);
  return mod.exports;
}

function main() {
  const paramsMod = loadTsModule('src/services/photo-recipes/localFilmRecipeParams.ts');
  const libMod = loadTsModule('src/services/photo-recipes/photoRecipeLibrary.ts', {
    '../user/usageLimits': { getFreeFilmRecipeCount: () => 5 }
  });

  const recipes = libMod.PHOTO_RECIPES;
  if (!Array.isArray(recipes) || recipes.length === 0) {
    throw new Error('PHOTO_RECIPES is empty or failed to load.');
  }

  const androidFilmDir = path.join(ROOT_DIR, 'android/app/src/main/assets/film');
  const iosFilmDir = path.join(ROOT_DIR, 'ios/AIPhotoCoach/FilmAssets');

  const fixtures = recipes.map((recipe) => {
    const params = paramsMod.normalizeRecipeForLocalEngine(recipe, {
      seed: 0.37,
      maxOutputEdge: 640
    });
    return {
      id: recipe.id,
      title: recipe.title,
      filmSimulation: recipe.filmSimulation ?? recipe.recipeParameters?.filmSimulation ?? '',
      params
    };
  });

  const uniqueLuts = new Set();
  const missingAssets = [];
  for (const item of fixtures) {
    const lutId = item.params.lutId;
    uniqueLuts.add(lutId);
    const androidLut = path.join(androidFilmDir, `${lutId}.lut3d`);
    const iosLut = path.join(iosFilmDir, `${lutId}.lut3d`);
    if (!fs.existsSync(androidLut)) {
      missingAssets.push(`android:${lutId}.lut3d (recipe=${item.id})`);
    }
    if (!fs.existsSync(iosLut)) {
      missingAssets.push(`ios:${lutId}.lut3d (recipe=${item.id})`);
    }
  }

  if (missingAssets.length > 0) {
    throw new Error(`Missing .lut3d assets:\n${missingAssets.join('\n')}`);
  }

  const targets = [
    path.join(ROOT_DIR, 'android/app/src/androidTest/assets/film_recipe_fixtures.json'),
    path.join(ROOT_DIR, 'ios/AIPhotoCoachTests/film_recipe_fixtures.json')
  ];

  const json = `${JSON.stringify(fixtures, null, 2)}\n`;
  for (const targetPath of targets) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, json, 'utf8');
  }

  console.log(
    `Exported ${fixtures.length} recipe fixtures across ${uniqueLuts.size} unique LUTs with 0 missing assets.`
  );
  for (const targetPath of targets) {
    console.log(`  -> ${path.relative(ROOT_DIR, targetPath)}`);
  }
}

main();
