(() => {
  "use strict";

  const PI = Math.PI;
  const TAU = 2 * PI;
  const DEG = PI / 180;
  const MOON_RADIUS_KM = 1737.4;
  const RELIEF_SCALE = 1.85;
  const SHADOW_STEPS_KM = [1.25, 2.6, 4.6, 7.4, 11.2, 17, 25, 37, 52, 74, 105, 150, 196];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  async function readTexture(url) {
    const image = await new Promise((resolve, reject) => {
      const pending = new Image();
      pending.decoding = "async";
      pending.onload = () => resolve(pending);
      pending.onerror = () => reject(new Error("Could not load lunar texture: " + url));
      pending.src = url;
    });

    const surface = document.createElement("canvas");
    surface.width = image.naturalWidth;
    surface.height = image.naturalHeight;
    const context = surface.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Canvas 2D is unavailable");
    context.drawImage(image, 0, 0);
    const { width, height } = surface;
    const pixels = context.getImageData(0, 0, width, height).data;
    return { width, height, pixels };
  }

  function terrainHeight(map, longitude, latitude) {
    const col = (0.5 + longitude / TAU) * map.width - 0.5;
    const row = clamp((0.5 - latitude / PI) * map.height - 0.5, 0, map.height - 1);
    const left = Math.floor(col);
    const top = Math.floor(row);
    const x0 = (left + map.width) % map.width;
    const x1 = (x0 + 1) % map.width;
    const y0 = top * map.width;
    const y1 = Math.min(top + 1, map.height - 1) * map.width;
    const fractionX = col - left;
    const fractionY = row - top;
    const upper = map.pixels[y0 + x0] * (1 - fractionX) + map.pixels[y0 + x1] * fractionX;
    const lower = map.pixels[y1 + x0] * (1 - fractionX) + map.pixels[y1 + x1] * fractionX;
    return upper * (1 - fractionY) + lower * fractionY;
  }

  function terrainSunlight(map, x, y, z, longitude, latitude, sun, heightStep) {
    const cosLatitude = Math.max(0.045, Math.cos(latitude));
    const sinLongitude = Math.sin(longitude);
    const cosLongitude = Math.cos(longitude);
    const eastSlope = RELIEF_SCALE * (
      terrainHeight(map, longitude + heightStep.longitude, latitude) -
      terrainHeight(map, longitude - heightStep.longitude, latitude)
    ) / (2 * MOON_RADIUS_KM * heightStep.longitude * cosLatitude);
    const northSlope = RELIEF_SCALE * (
      terrainHeight(map, longitude, latitude + heightStep.latitude) -
      terrainHeight(map, longitude, latitude - heightStep.latitude)
    ) / (2 * MOON_RADIUS_KM * heightStep.latitude);

    // The slope derivatives perturb the normal along the selenographic east and north tangents.
    const nx = x - eastSlope * cosLongitude + northSlope * y * sinLongitude;
    const ny = y - northSlope * cosLatitude;
    const nz = z + eastSlope * sinLongitude + northSlope * y * cosLongitude;
    const normalLength = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const incidence = (nx * sun.x + ny * sun.y + nz * sun.z) / normalLength;
    return Math.max(0, incidence);
  }

  function terrainShadow(map, x, y, z, longitude, latitude, sun) {
    const surfaceRadius = MOON_RADIUS_KM + terrainHeight(map, longitude, latitude) * RELIEF_SCALE + 0.13;
    let clearance = Infinity;
    for (const distance of SHADOW_STEPS_KM) {
      const rayX = surfaceRadius * x + distance * sun.x;
      const rayY = surfaceRadius * y + distance * sun.y;
      const rayZ = surfaceRadius * z + distance * sun.z;
      const rayRadius = Math.sqrt(rayX * rayX + rayY * rayY + rayZ * rayZ);
      const rayLongitude = Math.atan2(rayX, rayZ);
      const rayLatitude = Math.asin(clamp(rayY / rayRadius, -1, 1));
      const surface = RELIEF_SCALE * terrainHeight(map, rayLongitude, rayLatitude);
      clearance = Math.min(clearance, rayRadius - MOON_RADIUS_KM - surface);
      if (clearance < -0.19) return 0;
    }
    return clamp((clearance + 0.19) / 0.34, 0, 1);
  }

  function writeColor(color, longitude, latitude, output, offset, sunlight, earthshine) {
    const col = (0.5 + longitude / TAU) * color.width - 0.5;
    const row = clamp((0.5 - latitude / PI) * color.height - 0.5, 0, color.height - 1);
    const left = Math.floor(col);
    const top = Math.floor(row);
    const x0 = (left + color.width) % color.width;
    const x1 = (x0 + 1) % color.width;
    const y0 = top * color.width;
    const y1 = Math.min(top + 1, color.height - 1) * color.width;
    const fractionX = col - left;
    const fractionY = row - top;
    const northwest = (y0 + x0) * 4;
    const northeast = (y0 + x1) * 4;
    const southwest = (y1 + x0) * 4;
    const southeast = (y1 + x1) * 4;
    const pixels = color.pixels;

    const sampleChannel = channel => (
      (pixels[northwest + channel] * (1 - fractionX) + pixels[northeast + channel] * fractionX) * (1 - fractionY) +
      (pixels[southwest + channel] * (1 - fractionX) + pixels[southeast + channel] * fractionX) * fractionY
    ) / 255;
    const red = sampleChannel(0);
    const green = sampleChannel(1);
    const blue = sampleChannel(2);
    const neutral = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    output[offset] = toDisplay((0.68 * red + 0.32 * neutral) ** 2.2 * (sunlight * 1.045 + earthshine * 0.70));
    output[offset + 1] = toDisplay((0.68 * green + 0.32 * neutral) ** 2.2 * (sunlight * 1.013 + earthshine * 0.88));
    output[offset + 2] = toDisplay((0.68 * blue + 0.32 * neutral) ** 2.2 * (sunlight * 0.96 + earthshine * 1.12));
  }

  function toDisplay(linear) {
    const compressed = linear < 0.58 ? linear : 0.58 + 0.39 * (1 - Math.exp(-(linear - 0.58) / 0.39));
    return 255 * (compressed < 0.0031308 ? compressed * 12.92 : 1.055 * compressed ** (1 / 2.4) - 0.055);
  }

  function orientation(state) {
    const longitude = state.subObserverLongitudeDegrees * DEG;
    const latitude = state.subObserverLatitudeDegrees * DEG;
    const northAngle = state.northAngleDegrees * DEG;
    const slon = Math.sin(longitude);
    const clon = Math.cos(longitude);
    const slat = Math.sin(latitude);
    const clat = Math.cos(latitude);
    const spinSin = Math.sin(northAngle);
    const spinCos = Math.cos(northAngle);

    const towardObserver = { x: slon * clat, y: slat, z: clon * clat };
    const right = {
      x: clon * spinCos - slon * slat * spinSin,
      y: clat * spinSin,
      z: -slon * spinCos - clon * slat * spinSin
    };
    const up = {
      x: -clon * spinSin - slon * slat * spinCos,
      y: clat * spinCos,
      z: slon * spinSin - clon * slat * spinCos
    };
    const limb = state.brightLimbAngleDegrees * DEG;
    const depth = 2 * state.illuminatedFraction - 1;
    const lateral = Math.sqrt(1 - depth * depth);
    const lightRight = lateral * Math.sin(limb);
    const lightUp = lateral * Math.cos(limb);
    const sun = {
      x: lightRight * right.x + lightUp * up.x + depth * towardObserver.x,
      y: lightRight * right.y + lightUp * up.y + depth * towardObserver.y,
      z: lightRight * right.z + lightUp * up.z + depth * towardObserver.z
    };
    return { towardObserver, right, up, sun };
  }

  function renderDisk(context, size, color, elevation, state) {
    const frame = context.createImageData(size, size);
    const { towardObserver, right, up, sun } = orientation(state);
    const heightStep = { longitude: TAU / elevation.width, latitude: PI / elevation.height };
    const exposure = 2.39 - 0.86 * clamp((state.illuminatedFraction - 0.35) / 0.65, 0, 1);
    const radius = size * 0.486;
    const center = (size - 1) / 2;

    for (let row = 0; row < size; row++) {
      const screenY = (center - row) / radius;
      if (Math.abs(screenY) >= 1) continue;
      const span = radius * Math.sqrt(1 - screenY * screenY);
      const first = Math.max(0, Math.ceil(center - span));
      const last = Math.min(size - 1, Math.floor(center + span));

      for (let col = first; col <= last; col++) {
        const screenX = (col - center) / radius;
        const radiusSquared = screenX * screenX + screenY * screenY;
        const screenZ = Math.sqrt(Math.max(0, 1 - radiusSquared));
        const x = right.x * screenX + up.x * screenY + towardObserver.x * screenZ;
        const y = right.y * screenX + up.y * screenY + towardObserver.y * screenZ;
        const z = right.z * screenX + up.z * screenY + towardObserver.z * screenZ;
        const longitude = Math.atan2(x, z);
        const latitude = Math.asin(clamp(y, -1, 1));

        const sphericalIncidence = x * sun.x + y * sun.y + z * sun.z;
        let direct = 0;
        if (sphericalIncidence > -0.032) {
          const incidence = terrainSunlight(elevation, x, y, z, longitude, latitude, sun, heightStep);
          if (incidence > 0) {
            const shadow = sphericalIncidence < 0.49 ? terrainShadow(elevation, x, y, z, longitude, latitude, sun) : 1;
            const emission = Math.max(0.10, screenZ);
            const scattering = Math.min(1.46, (2 * incidence / (incidence + emission)) ** 0.92);
            direct = (0.78 * scattering + 0.22 * incidence) * shadow * exposure;
          }
        }

        const earthshine = 0.018 + screenZ * 0.020;
        const offset = (row * size + col) * 4;
        writeColor(color, longitude, latitude, frame.data, offset, direct, earthshine);
        frame.data[offset + 3] = Math.min(1, (1 - Math.sqrt(radiusSquared)) * radius) * 255;
      }
    }

    context.putImageData(frame, 0, 0);
  }

  async function create(canvas, {
    colorUrl = "assets/lroc-color.jpg",
    heightUrl = "assets/lola-height.png"
  } = {}) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D is unavailable");

    const [color, encodedHeights] = await Promise.all([readTexture(colorUrl), readTexture(heightUrl)]);
    const heights = new Float32Array(encodedHeights.width * encodedHeights.height);
    for (let index = 0; index < heights.length; index++) {
      const offset = index * 4;
      const high = encodedHeights.pixels[offset];
      const low = encodedHeights.pixels[offset + 1];
      heights[index] = ((high << 8) | low) * 0.0005 - 10;
    }
    const elevation = { width: encodedHeights.width, height: encodedHeights.height, pixels: heights };
    let previousKey;
    let previousSize = 0;

    return {
      render({
        illuminatedFraction,
        brightLimbAngleDegrees,
        subObserverLongitudeDegrees = 0,
        subObserverLatitudeDegrees = 0,
        northAngleDegrees = 0
      }) {
        const values = [illuminatedFraction, brightLimbAngleDegrees, subObserverLongitudeDegrees, subObserverLatitudeDegrees, northAngleDegrees];
        if (values.some(value => !Number.isFinite(value))) throw new Error("Invalid lunar rendering coordinates");
        const scale = Math.min(2, window.devicePixelRatio || 1);
        const target = (canvas.clientWidth || 128) * scale;
        const size = clamp(Math.ceil(target / 64) * 64, 192, 576);
        const key = values.join(",");
        if (key === previousKey && size <= previousSize) return;
        canvas.width = size;
        canvas.height = size;
        renderDisk(context, size, color, elevation, {
          illuminatedFraction: clamp(illuminatedFraction, 0, 1),
          brightLimbAngleDegrees,
          subObserverLongitudeDegrees,
          subObserverLatitudeDegrees,
          northAngleDegrees
        });
        previousKey = key;
        previousSize = size;
      }
    };
  }

  window.SuwonMoonRenderer = { create };
})();
