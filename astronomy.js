(() => {
  "use strict";

  const astronomy = window.Astronomy;
  const { Moon, Sun } = astronomy.Body;
  const observer = new astronomy.Observer(37.2634, 127.0287, 0);
  const radians = Math.PI / 180;
  const radiusInAu = 1737.4 / 149597870.7;
  const horizonRefraction = 34 / 60;
  const phaseNames = [
    "삭", "초승달", "상현달", "차오르는 달", "보름달", "기우는 달", "하현달", "그믐달"
  ];

  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  function unit(vector) {
    const length = Math.hypot(vector.x, vector.y, vector.z);
    return { x: vector.x / length, y: vector.y / length, z: vector.z / length };
  }

  function latitude(z) {
    return Math.asin(Math.max(-1, Math.min(1, z))) / radians;
  }

  function bodyCoordinates(view, axis) {
    // IAU spin is measured eastward from the equatorial node to the prime meridian.
    const rightAscension = axis.ra * 15 * radians;
    const node = { x: -Math.sin(rightAscension), y: Math.cos(rightAscension), z: 0 };
    const quarterTurn = cross(axis.north, node);
    const spin = (axis.spin % 360) * radians;
    const cosSpin = Math.cos(spin);
    const sinSpin = Math.sin(spin);
    const primeMeridian = {
      x: node.x * cosSpin + quarterTurn.x * sinSpin,
      y: node.y * cosSpin + quarterTurn.y * sinSpin,
      z: node.z * cosSpin + quarterTurn.z * sinSpin
    };
    const east = cross(axis.north, primeMeridian);

    // view points from the observer to the Moon. Invert it to locate the observer on the lunar sphere.
    return {
      subEarthLongitude: Math.atan2(-dot(view, east), -dot(view, primeMeridian)) / radians,
      subEarthLatitude: latitude(-dot(view, axis.north))
    };
  }

  function observe(date, { events = true } = {}) {
    const lunar = astronomy.Equator(Moon, date, observer, false, true);
    const solar = astronomy.Equator(Sun, date, observer, false, true);
    const rotateToHorizon = astronomy.Rotation_EQJ_HOR(date, observer);
    const moonInSky = astronomy.RotateVector(rotateToHorizon, lunar.vec);
    const sunInSky = astronomy.RotateVector(rotateToHorizon, solar.vec);
    const moonPosition = astronomy.HorizonFromVector(moonInSky, "normal");
    const sunPosition = astronomy.HorizonFromVector(sunInSky, "normal");
    const sightline = unit(moonInSky);
    const bearing = moonPosition.lon * radians;

    // Horizontal coordinates are north, west, up. The level camera keeps the latter vertical.
    const right = { x: -Math.sin(bearing), y: -Math.cos(bearing), z: 0 };
    const up = cross(right, sightline);
    const sunlight = unit({
      x: sunInSky.x - moonInSky.x,
      y: sunInSky.y - moonInSky.y,
      z: sunInSky.z - moonInSky.z
    });
    const brightLimbAngle = Math.atan2(-dot(sunlight, up), dot(sunlight, right));
    const illuminatedFraction = Math.max(0, Math.min(1, (1 - dot(sunlight, sightline)) / 2));

    const lightTravelMilliseconds = lunar.dist * 499004.8;
    const emissionTime = new Date(Number(date) - lightTravelMilliseconds);
    const axis = astronomy.RotationAxis(Moon, emissionTime);
    const pole = astronomy.RotateVector(rotateToHorizon, axis.north);
    const northAngle = Math.atan2(dot(pole, right), dot(pole, up));
    const surface = bodyCoordinates(unit(lunar.vec), axis);
    const phaseName = phaseNames[Math.round(astronomy.MoonPhase(date) / 45) % 8];
    const apparentUpperEdge = latitude(sightline.z) + Math.asin(radiusInAu / lunar.dist) / radians
      + horizonRefraction;

    const moonrise = events ? astronomy.SearchRiseSet(Moon, observer, +1, date, 3) : null;
    const moonset = events ? astronomy.SearchRiseSet(Moon, observer, -1, date, 3) : null;

    return {
      altitude: moonPosition.lat,
      azimuth: moonPosition.lon,
      sunAltitude: sunPosition.lat,
      aboveHorizon: apparentUpperEdge >= 0,
      illuminatedFraction,
      phaseName,
      brightLimbAngle,
      lightAngle: brightLimbAngle,
      northAngle,
      ...surface,
      nextRise: moonrise?.date ?? null,
      nextSet: moonset?.date ?? null
    };
  }

  window.SuwonAstronomy = { observe };
})();
