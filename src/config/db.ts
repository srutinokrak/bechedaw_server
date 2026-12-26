import { Db, MongoClient } from "mongodb";

let client: MongoClient | undefined;
let database: Db | undefined;
let connection: Promise<Db> | undefined;

export async function connectToDatabase(): Promise<Db> {
  if (database) {
    return database;
  }
  if (connection) return connection;

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;

  if (!uri) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!dbName) {
    throw new Error("DB_NAME is not configured");
  }

  connection = (async () => {
    const mongoClient = new MongoClient(uri);
    try {
      await mongoClient.connect();
      client = mongoClient;
      database = mongoClient.db(dbName);
      return database;
    } catch (error) {
      await mongoClient.close();
      throw error;
    }
  })();
  try {
    return await connection;
  } finally {
    connection = undefined;
  }
}

export function getDatabase(): Db {
  if (!database) {
    throw new Error("Database is not connected");
  }

  return database;
}

export function getMongoClient(): MongoClient {
  if (!client) {
    throw new Error("Database is not connected");
  }

  return client;
}

export async function closeDatabaseConnection(): Promise<void> {
  if (client) {
    await client.close();
  }

  client = undefined;
  database = undefined;
}
