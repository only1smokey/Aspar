import { MongoClient, ServerApiVersion } from "mongodb";

const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/planner";
const dbName = process.env.MONGODB_DB ?? "planner";

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
}

if (!global.mongoClientPromise) {
  const client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: false,
    },
  });

  global.mongoClientPromise = client.connect();
}

const clientPromise = global.mongoClientPromise;

export async function getDb() {
  const client = await clientPromise;
  return client.db(dbName);
}

export async function ensureIndexes() {
  const db = await getDb();

  await Promise.all([
    db.collection("notes").createIndex({ createdAt: -1 }),
    db.collection("todos").createIndex({ done: 1, dueAt: 1 }),
    db.collection("events").createIndex({ start: 1 }),
    db.collection("hevyWorkouts").createIndex({ id: 1 }, { unique: true }),
    db.collection("hevyWorkouts").createIndex({ start_time: -1 }),
    db.collection("hevyWorkouts").createIndex({ lastFullSyncRunId: 1 }),
    db.collection("hevyRoutines").createIndex({ _hevyKey: 1 }, { unique: true }),
    db.collection("hevyRoutineFolders").createIndex({ _hevyKey: 1 }, { unique: true }),
    db.collection("hevyExerciseTemplates").createIndex({ _hevyKey: 1 }, { unique: true }),
    db.collection("hevyBodyMeasurements").createIndex({ _hevyKey: 1 }, { unique: true }),
    db.collection("hevyExerciseHistory").createIndex({ _hevyKey: 1 }, { unique: true }),
    db.collection("hevyExerciseHistory").createIndex({ workout_start_time: -1 }),
    db.collection("hevyUserInfo").createIndex({ key: 1 }, { unique: true }),
    db.collection("suggestedEvents").createIndex({ status: 1, start: 1 }),
    db.collection("suggestedEvents").createIndex({ sourceNoteId: 1 }),
    db.collection("settings").createIndex({ key: 1 }, { unique: true }),
    db.collection("aiCache").createIndex({ key: 1 }, { unique: true }),
    db.collection("aiCache").createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0 },
    ),
    db.collection("aiUsage").createIndex({ day: -1, model: 1, kind: 1 }),
  ]);
}
