// Level definitions + visual themes (decorations per level).
import { T } from './textures.js';

export const THEMES = {
  grass: {
    name: 'Зелёные луга',
    floor: T.GRASS_TOP, floorAlt: T.DIRT, wall: T.GRASS_SIDE, cap: T.STONE_BRICKS,
    skyTop: '#5aa7ff', skyHorizon: '#cfe9ff', fog: '#cfe6ff', fogFar: 150,
    hemiSky: '#bfe3ff', hemiGround: '#5a7a3a', hemiInt: 0.8,
    sun: '#fff2d0', sunInt: 1.25, sunPos: [60, 90, 30],
    particle: 'pollen', particleColor: '#fff3b0',
    decor: 'oak', accent: '#ffd54a', night: false,
  },
  desert: {
    name: 'Пустыня',
    floor: T.SAND, floorAlt: T.SANDSTONE, wall: T.SANDSTONE, cap: T.SAND,
    skyTop: '#7ec8ff', skyHorizon: '#ffe9b8', fog: '#f4dfae', fogFar: 160,
    hemiSky: '#ffe9b8', hemiGround: '#c9a86a', hemiInt: 0.85,
    sun: '#fff0c0', sunInt: 1.4, sunPos: [40, 80, 60],
    particle: 'dust', particleColor: '#f0d8a0',
    decor: 'cactus', accent: '#ffb54a', night: false,
  },
  winter: {
    name: 'Снежная долина',
    floor: T.SNOW, floorAlt: T.SNOW_BRICK, wall: T.SNOW_SIDE, cap: T.SNOW,
    skyTop: '#8fc1ff', skyHorizon: '#eaf4ff', fog: '#e6f1ff', fogFar: 140,
    hemiSky: '#eaf4ff', hemiGround: '#8a9ab0', hemiInt: 0.8,
    sun: '#ffffff', sunInt: 1.15, sunPos: [50, 70, -40],
    particle: 'snow', particleColor: '#ffffff',
    decor: 'spruce', accent: '#7fd8ff', night: false,
  },
  nether: {
    name: 'Незер',
    floor: T.NETHERRACK, floorAlt: T.SOUL_SAND, wall: T.NETHER_BRICK, cap: T.GLOWSTONE,
    skyTop: '#2a0505', skyHorizon: '#5a1410', fog: '#3a0a0a', fogFar: 110,
    hemiSky: '#6a2a18', hemiGround: '#2a0808', hemiInt: 0.55,
    sun: '#ff8a4a', sunInt: 0.9, sunPos: [0, 30, 60],
    particle: 'embers', particleColor: '#ff8a3a',
    decor: 'nether', accent: '#ff5a2a', night: true,
  },
  end: {
    name: 'Энд',
    floor: T.END_STONE, floorAlt: T.PURPUR, wall: T.END_STONE, cap: T.PURPUR,
    skyTop: '#0a0614', skyHorizon: '#2a1a4a', fog: '#140a2a', fogFar: 130,
    hemiSky: '#4a3a6a', hemiGround: '#1a1030', hemiInt: 0.6,
    sun: '#c9a6ff', sunInt: 0.8, sunPos: [0, 50, -60],
    particle: 'spores', particleColor: '#d0a6ff',
    decor: 'chorus', accent: '#c36bff', night: true,
  },
};

export const LEVELS = [
  { theme: 'grass',  R: 9,  C: 9,  coins: 16, npcs: 3, seed: 101, braid: 0.14 },
  { theme: 'desert', R: 11, C: 11, coins: 22, npcs: 4, seed: 202, braid: 0.16 },
  { theme: 'winter', R: 13, C: 13, coins: 28, npcs: 4, seed: 303, braid: 0.17 },
  { theme: 'nether', R: 15, C: 15, coins: 34, npcs: 5, seed: 404, braid: 0.18 },
  { theme: 'end',    R: 17, C: 17, coins: 40, npcs: 6, seed: 505, braid: 0.19 },
];
