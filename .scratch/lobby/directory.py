from pathlib import Path
p=Path('src/shared/protocol.ts');s=p.read_text();s='import type { RoomSettings, RoomListing } from "./directory";\n'+s;s=s.replace('export type ClientMessage =','export type ClientMessage =\n  | { type: "watch-rooms" }\n  | { type: "leave-room" }\n  | { type: "close-room" }\n  | { type: "pair-controller"; code: string; token: string }');s=s.replace('type: "create-room"; token?: string','type: "create-room"; token?: string; settings?: RoomSettings; profile?: PlayerProfile');s=s.replace('export type ErrorReason =','export type ErrorReason =\n  | "pairing-required"\n  | "already-in-room"');s=s.replace('export type ServerMessage =','export type ServerMessage =\n  | { type: "room-directory"; rooms: RoomListing[] }\n  | { type: "room-closed"; reason: "owner-left" | "owner-timeout" | "left" }');s=s.replace('type: "room-created"; code: string','type: "room-created"; code: string; pairCode?: string');p.write_text(s)
p=Path('src/server/rooms.ts');s=p.read_text();s='import { parseRoomSettings, type RoomSettings, type RoomListing } from "../shared/directory";\n'+s;s=s.replace('interface Room {','interface Room {\n  settings?: RoomSettings;\n  ownerName?: string;\n  parent?: Room;\n  pairCode?: string;');s=s.replace('      case "create-room":\n        return { type: "create-room", token };','''      case "watch-rooms": case "leave-room": case "close-room":
        return {type: m.type};
      case "pair-controller":
        if (typeof m.code === "string" && token) return {type: m.type, code: m.code, token};
        break;
      case "create-room": {
        const settings = parseRoomSettings(m.settings);
        if (m.settings !== undefined && (!settings || !token || !parseProfile(m.profile))) break;
        return { type: "create-room", token, settings, profile: parseProfile(m.profile) ?? undefined };
      }''');s=s.replace('  const seats = new Map<WebSocket, Seat>();','''  const seats = new Map<WebSocket, Seat>();
  const watchers = new Set<WebSocket>();
  function directory() {
    const listings: RoomListing[] = [...rooms.values()].filter(r => r.settings?.visibility === "public" && !r.parent).map(r => ({
      ...r.settings!, code: r.code, owner: r.ownerName!,
      occupancy: r.settings!.mode === "online" ? 1 + Number(!!r.opponent) : r.players.filter((p, i) => p.connected || !!r.reservations[i]).length,
      phase: r.game && r.game.phase !== "lobby" ? "playing" : "waiting",
    }));
    watchers.forEach(ws => send(ws, {type: "room-directory", rooms: listings}));
  }
  function closeRoom(room: Room, reason: "owner-left" | "owner-timeout" | "left") {
    const members = [room, ...(room.opponent ? [room.opponent] : [])];
    unlink(room);
    for (const r of members) {
      rooms.delete(r.code);
      for (const ws of [r.host, ...r.controllers]) if (ws) {
        seats.delete(ws);
        send(ws, {type: "room-closed", reason});
      }
    }
    directory();
  }''');s=s.replace('  function broadcast(room: Room) {\n','  function broadcast(room: Room) {\n    directory();\n');s=s.replace('    profile?: PlayerProfile,\n  ) {\n    leave(ws);','''    profile?: PlayerProfile,
    pairing = false,
  ) {
    if (seats.has(ws)) return send(ws, {type: "error", reason: "already-in-room"});''');s=s.replace('    const free = (i: number) =>','''    if ((room.settings?.mode === "online" || room.parent) && !pairing && !room.reservations.some(r => r?.token === token))
      return send(ws, {type: "error", reason: "pairing-required"});
    const limit = room.settings?.mode === "online" || room.parent ? 1 : MAX_CONTROLLERS;
    const free = (i: number) =>''');s=s.replace('      i < MAX_CONTROLLERS &&','      i < limit &&');s=s.replace('while (slot < MAX_CONTROLLERS && !free(slot))','while (slot < limit && !free(slot))').replace('if (slot >= MAX_CONTROLLERS)','if (slot >= limit)');s=s.replace('if (profile && reserved < 0)','if (profile && reserved < 0 && !pairing)');s=s.replace('    switch (msg.type) {','''    switch (msg.type) {
      case "watch-rooms":
        watchers.add(ws); directory(); return;
      case "pair-controller": {
        const target = [...rooms.values()].find(r => r.pairCode === msg.code.trim().toUpperCase());
        if (!target) return send(ws, {type: "error", reason: "room-not-found"});
        return join(ws, target.code, 0, msg.token, undefined, true);
      }
      case "close-room":
        if (seat?.slot !== "host" || !seat.room.settings || seat.room.parent) break;
        return closeRoom(seat.room, "owner-left");
      case "leave-room": {
        if (!seat) return send(ws, {type: "room-closed", reason: "left"});
        if (seat.slot === "host") {
          if (!seat.room.parent) return closeRoom(seat.room, "owner-left");
          const owner = seat.room.parent;
          unlink(seat.room);
          rooms.delete(seat.room.code);
          [seat.room.host, ...seat.room.controllers].forEach(c => {
            if (c) {seats.delete(c); send(c, {type: "room-closed", reason: "left"});}
          });
          owner.accepting = true;
          broadcast(owner);
        } else {
          leave(ws);
          seat.room.reservations[seat.slot] = undefined;
          seat.room.players[seat.slot]!.profile = defaultProfile(seat.slot);
          if (seat.room.game) {
            const members = seat.room.game.rooms, kind = seat.room.game.kind;
            endGame(seat.room); newGame(members, kind);
          } else broadcast(seat.room);
          send(ws, {type: "room-closed", reason: "left"});
        }
        directory(); return;
      }''',1);s=s.replace('send(ws, { type: "room-created", code: room.code });','send(ws, { type: "room-created", code: room.code, ...(room.pairCode ? {pairCode: room.pairCode} : {}) });');s=s.replace('      case "create-room": {\n        leave(ws);','''      case "create-room": {
        if (seat) return send(ws, {type: "error", reason: "already-in-room"});''');s=s.replace('          code: newCode(),','''          code: newCode(),
          settings: msg.settings,
          ownerName: msg.profile?.name,
          pairCode: msg.settings?.mode === "online" ? randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase() : undefined,''');s=s.replace('        rooms.set(room.code, room);','''        if (msg.profile && msg.settings?.mode === "online") room.players[0]!.profile = msg.profile;
        rooms.set(room.code, room);''');s=s.replace('        return broadcast(room);','''        if (room.settings?.mode === "local2") newGame([room], "local2");
        if (room.settings?.mode === "online") room.accepting = true;
        return broadcast(room);''',1);s=s.replace('        p.profile = uniqueProfile(seat.room, seat.slot, msg.profile);','''        p.profile = uniqueProfile(seat.room, seat.slot, {
          ...msg.profile,
          name: seat.room.settings?.mode === "online" || seat.room.parent ? p.profile.name : msg.profile.name,
        });''');s=s.replace('      case "end-game":\n        if (seat?.slot !== "host") break;','''      case "end-game":
        if (seat?.slot !== "host") break;
        if (seat.room.settings || seat.room.parent) {
          const g = seat.room.game;
          if (g) { const members = g.rooms, kind = g.kind; endGame(seat.room); newGame(members, kind); }
          return;
        }''');s=s.replace('if (member.expiresAt !== undefined)','if (member.expiresAt !== undefined && !member.settings)');s=s.replace('        mine.opponent = theirs;','''        if (theirs.settings) {
          mine.parent = theirs;
          mine.players[0]!.profile = uniqueProfile(theirs, -1, mine.players[0]!.profile);
          mine.pairCode = randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
          send(ws, {type: "room-created", code: mine.code, pairCode: mine.pairCode});
        }
        mine.opponent = theirs;''');s=s.replace('if (msg.profile && msg.settings?.mode === "online")','if (msg.profile)');s=s.replace('      if (room.expiresAt !== undefined && room.expiresAt <= Date.now()) {','''      if (room.expiresAt !== undefined && room.expiresAt <= Date.now()) {
        if (room.settings) {closeRoom(room, "owner-timeout"); return;}
        if (room.parent) {handle(room.host, {type: "leave-room"}); return;}''');s=s.replace('ws.on("close", () => leave(ws));','ws.on("close", () => {watchers.delete(ws); leave(ws);});');p.write_text(s)
