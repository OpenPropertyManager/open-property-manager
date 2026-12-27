import type { Room } from "./types";

/** The rooms a new home starts with. */
export const defaultRooms = (): Room[] => [
  { id: "living", name: { k: "room.living" }, x: 2, y: 2, w: 54, h: 36 },
  { id: "kitchen", name: { k: "room.kitchen" }, x: 56, y: 2, w: 42, h: 24 },
  { id: "hallway", name: { k: "room.hallway" }, x: 56, y: 26, w: 16, h: 42 },
  { id: "bathroom", name: { k: "room.bathroom" }, x: 72, y: 26, w: 26, h: 42 },
  { id: "bedroom", name: { k: "room.bedroom" }, x: 2, y: 38, w: 54, h: 30 },
];

/** A simple drawing for a list of rooms: rows of equal blocks. Real drawings can be uploaded. */
export function layoutRooms(rooms: Pick<Room, "id" | "name">[]): Room[] {
  const rows = rooms.length <= 3 ? 1 : rooms.length <= 8 ? 2 : 3;
  const perRow = Math.ceil(rooms.length / rows);
  return rooms.map((r, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, rooms.length - row * perRow);
    const w = 96 / inRow;
    return { ...r, x: 2 + (i % perRow) * w, y: 2 + row * (66 / rows), w, h: 66 / rows };
  });
}
