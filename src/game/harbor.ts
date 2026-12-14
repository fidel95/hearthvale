// The harbor district's layout, shared by its models (harborModels.ts) and
// the boats that use them (HarborView.ts), so a boat ties up exactly where
// its pier leaves room for it.
//
// Everything here is in a building's own frame, in tiles: its footprint's
// center at the origin, x across, and z pointing out to sea (the building's
// front, before it's turned). A pier's jetty starts at the front edge of the
// footprint (z = depth / 2) and reaches out over the water from there.

// The top of the jetties, pontoons and landing stages: just above the waves
// (the sea rests at SEA_LEVEL 0.06 in coast.ts and swells 0.03 either way).
export const DECK_Y = 0.17

// Where a boat floats: its hull sits a little low in the water, as ShipView's do.
export const HULL_Y = -0.03

// The Fishing Pier (2×2): a jetty down the middle out to z = 3, with a
// T-head at its end. The fishing boat ties up alongside the jetty, on its
// right, its bow in toward the shore.
export const PIER = {
  jetty: { halfWidth: 0.21, end: 2.95 },
  berth: { x: 0.44, z: 1.95 },
}

// The Marina (3×2): a pontoon out the middle with finger piers across it.
// Four slips, two each side, between the fingers; a sailboat lies in each
// with its bow in toward the pontoon (side: which side of the pontoon).
// The two outer ones go out for a sail now and then.
export const MARINA = {
  pontoon: { halfWidth: 0.14, end: 2.95 },
  fingers: [1.3, 1.95, 2.6], // z of each finger pier
  berths: [
    { x: -0.56, z: 1.62, side: -1 },
    { x: 0.56, z: 1.62, side: 1 },
    { x: -0.56, z: 2.28, side: -1 },
    { x: 0.56, z: 2.28, side: 1 },
  ],
}

// The Ferry Terminal (3×2): a gangway out to a landing stage, where the
// ferry ties up bow first (its bow door on the ramp), lying out to sea behind it.
export const FERRY = {
  landing: 2.05, // z of the landing stage's seaward edge, where the bow ties up
  length: 1.4, // the ferry, bow to stern
}

// The Boatyard (3×2): its slipway, down the shed's middle into the water.
export const SLIPWAY = { x: 0.35, halfWidth: 0.26, end: 1.9 }
