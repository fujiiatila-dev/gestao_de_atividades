import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

// Each run owns one schema, including on a populated developer database.
test("Fluxo do piloto com sessões concorrentes e isolamento por organização", async (t) => {
  assert.ok(
    process.env.DATABASE_URL,
    "Defina DATABASE_URL para testar no PostgreSQL",
  );
  const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  const schema = "test_" + randomUUID().replaceAll("-", "");
  await admin.query("CREATE SCHEMA " + schema);
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("options", "-c search_path=" + schema);
  process.env.DATABASE_URL = url.href;
  const { pool, migrate, hashPassword } = await import("../dist/db.js");
  const { app } = await import("../dist/server.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api";
  function browser() {
    let cookie = "";
    return async (method, path, body, code = 200) => {
      const response = await fetch(base + path, {
        method,
        headers: { cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const next = response.headers.get("set-cookie");
      if (next) cookie = next.split(";")[0];
      const result = await response.text();
      assert.equal(response.status, code, method + " " + path + " " + result);
      return result && JSON.parse(result);
    };
  }
  await migrate();
  await migrate();
  const manager = browser(),
    ana = browser(),
    other = browser(),
    outsider = browser();
  const temp = randomUUID(),
    secret = randomUUID();
  const hash = await hashPassword(temp);
  for (const [org, email] of [
    ["Principal", "gestora@test.local"],
    ["Outra", "externa@test.local"],
  ]) {
    const organization = (
      await pool.query(
        "INSERT INTO organizations(name) VALUES($1) RETURNING id",
        [org],
      )
    ).rows[0].id;
    await pool.query(
      "INSERT INTO users(org,name,email,role,password_hash) VALUES($1,'Gestora',$2,'manager',$3)",
      [organization, email, hash],
    );
  }
  async function login(client, email) {
    await client("POST", "/auth/login", { email, password: temp });
    await client(
      "GET",
      "/occurrences?from=2031-01-01&to=2031-01-31",
      undefined,
      403,
    );
    await client("POST", "/auth/password", {
      currentPassword: temp,
      newPassword: secret,
    });
  }
  await login(manager, "gestora@test.local");
  await login(outsider, "externa@test.local");
  const sector = await manager("POST", "/sectors", { name: "Recepção" }, 201);
  const account = await manager(
    "POST",
    "/users",
    {
      name: "Ana",
      email: "ana@test.local",
      password: temp,
      role: "collaborator",
    },
    201,
  );
  const bia = await manager(
    "POST",
    "/users",
    {
      name: "Bia",
      email: "bia@test.local",
      password: temp,
      role: "collaborator",
    },
    201,
  );
  await login(ana, "ana@test.local");
  await login(other, "bia@test.local");
  const defaultHours = { start: "07:00", end: "19:00" };
  const revisedHours = { start: "08:30", end: "17:30" };
  assert.deepEqual(await ana("GET", "/work-hours"), defaultHours);
  await ana("PUT", "/work-hours", revisedHours, 403);
  await manager("PUT", "/work-hours", { start: "18:00", end: "08:00" }, 400);
  assert.deepEqual(await manager("PUT", "/work-hours", revisedHours), revisedHours);
  assert.deepEqual(await ana("GET", "/work-hours"), revisedHours);
  assert.deepEqual(await outsider("GET", "/work-hours"), defaultHours);
  const future = new Date();
  future.setUTCFullYear(future.getUTCFullYear() + 1);
  future.setUTCMonth(0, 1);
  const date = (n) => {
    const d = new Date(future);
    d.setUTCDate(n);
    return d.toISOString().slice(0, 10);
  };
  const config = {
    title: "Abertura",
    instruction: "Preparar o balcão",
    sectorId: sector.id,
    assigneeId: account.id,
    time: "07:00",
    startDate: date(1),
    weekdays: [1, 3],
  };
  const routine = await manager("POST", "/routines", config, 201);
  const period = "/occurrences?from=" + date(1) + "&to=" + date(31);
  const [first, second] = await Promise.all([
    manager("GET", period),
    ana("GET", period),
  ]);
  assert.deepEqual(first, second);
  assert.ok(first.length >= 8);
  assert.equal(new Set(first.map((x) => x.date)).size, first.length);
  assert.equal((await other("GET", period)).length, 0);
  assert.equal((await outsider("GET", period)).length, 0);
  const path = "/occurrences/" + first[0].id;
  for (const who of [other, outsider]) {
    await who("GET", path + "/history", undefined, 404);
    await who("PATCH", path + "/status", { status: "done", version: 1 }, 404);
  }
  await ana("PATCH", path + "/status", { status: "blocked", version: 1 }, 400);
  await ana("PATCH", path + "/status", {
    status: "blocked",
    version: 1,
    reason: "Chave ausente",
  });
  await ana("PATCH", path + "/status", { status: "done", version: 1 }, 409);
  await ana("PATCH", path + "/status", { status: "done", version: 2 });
  const history = await manager("GET", path + "/history");
  assert.deepEqual(
    history.map((x) => [x.fromStatus, x.toStatus, x.reason, x.authorName]),
    [
      ["pending", "blocked", "Chave ausente", "Ana"],
      ["blocked", "done", null, "Ana"],
    ],
  );
  await manager("PUT", "/routines/" + routine.id, { ...config, time: "08:00" });
  const revised = await manager("GET", period);
  assert.equal(revised[0].time, "07:00");
  assert.equal(revised[1].time, "08:00");
  const moved = new Date(revised[1].date + "T12:00:00Z");
  moved.setUTCDate(moved.getUTCDate() + 1);
  const displaced = await manager("PATCH", "/occurrences/" + revised[1].id, {
    version: revised[1].version,
    date: moved.toISOString().slice(0, 10),
    time: "09:00",
  });
  assert.ok(
    !(await manager("GET", period)).some((x) => x.date === revised[1].date),
  );
  await manager("PATCH", "/occurrences/" + revised[2].id, {
    date: revised[1].date, version: revised[2].version,
  }, 409);
  const returned = await manager("PATCH", "/occurrences/" + displaced.id, {
    date: revised[1].date, version: displaced.version,
  });
  assert.equal(returned.id, revised[1].id);
  assert.equal(returned.date, revised[1].date);
  assert.equal((await manager("GET", period)).length, revised.length);
  await manager(
    "DELETE",
    "/occurrences/" + revised[2].id,
    { version: revised[2].version },
    204,
  );
  assert.ok(
    !(await manager("GET", period)).some((x) => x.id === revised[2].id),
  );
  await manager("DELETE", "/routines/" + routine.id, undefined, 204);
  assert.equal((await manager("GET", period)).length, 1);
  const scale = await manager("POST", "/routines", {
    ...config, weekdayAssignees: {3: bia.id},
  }, 201);
  const own = (rows) => rows.filter((row) => row.routineId === scale.id);
  const allDays = own(await manager("GET", period));
  const anaDays = own(await ana("GET", period));
  const biaDays = own(await other("GET", period));
  assert.ok(anaDays.length && biaDays.length);
  assert.equal(anaDays.length + biaDays.length, allDays.length);
  assert.ok(anaDays.every(row => new Date(row.date + "T12:00:00Z").getUTCDay() === 1));
  assert.ok(biaDays.every(row => new Date(row.date + "T12:00:00Z").getUTCDay() === 3));
  await ana("GET", "/occurrences/" + biaDays[0].id + "/history", undefined, 404);
  await manager("PUT", "/routines/" + scale.id, {
    ...config, weekdayAssignees: {1: bia.id},
  });
  assert.equal(own(await other("GET", period))[0].date, anaDays[0].date);
  await manager("PUT", "/routines/" + scale.id, {
    ...config, weekdayAssignees: {1: [account.id, bia.id]},
  });
  const shared = own(await ana("GET", period))[0];
  assert.deepEqual(new Set(shared.assigneeIds), new Set([account.id, bia.id]));
  assert.equal(own(await other("GET", period))[0].id, shared.id);
  await other("PATCH", "/occurrences/" + shared.id + "/status", {
    version: shared.version, status: "done",
  });
  assert.equal(own(await ana("GET", period))[0].status, "done");
  assert.equal((await ana("GET", "/occurrences/" + shared.id + "/history"))[0].authorName, "Bia");

  const timings = (await pool.query(`
    SELECT moment::date::text AS date,to_char(moment,'HH24:MI') AS time, offset_minutes
    FROM (SELECT (now() AT TIME ZONE 'America/Sao_Paulo') + make_interval(mins => offset_minutes) AS moment, offset_minutes
          FROM unnest(ARRAY[4,35]) AS offset_minutes) cases
  `)).rows;
  const organization = (await pool.query("SELECT org FROM users WHERE id=$1", [account.id])).rows[0].org;
  for (const timing of timings) {
    const point = {
      ...config, time: timing.time, startDate: timing.date, weekdays: [],
    };
    // Simula uma tarefa pontual que já estava programada antes da janela de corte.
    const {rows: [existing]} = await pool.query(
      `INSERT INTO routines(org,title,instruction,sector_id,assignee_id,time,start_date,weekdays)
       VALUES($1,'Pontual','Preparar balcão',$2,$3,$4,$5,'{}') RETURNING id`,
      [organization,sector.id,account.id,timing.time,timing.date],
    );
    await manager("PUT", "/routines/" + existing.id, {...point, assigneeId: bia.id});
    const result = await manager("GET", "/occurrences?from=" + timing.date + "&to=" + timing.date);
    assert.equal(result.find(row => row.routineId === existing.id)?.assigneeId,
      timing.offset_minutes === 4 ? account.id : bia.id);
  }
  await manager(
    "POST",
    "/users/" + account.id + "/reset",
    { password: randomUUID() },
    204,
  );
  await ana("GET", "/auth/session", undefined, 401);
});
