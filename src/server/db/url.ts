/** The MongoDB that "npm run dev" starts on this computer when MONGODB_URI is empty. */
export const LOCAL_DB_PORT = Number(process.env.LOCAL_DB_PORT || 27018);
export const LOCAL_SET = "store";
export const LOCAL_DATABASE_URI = `mongodb://127.0.0.1:${LOCAL_DB_PORT}/store?replicaSet=${LOCAL_SET}`;
export const databaseUri = () => {
  if (process.env.VERCEL && !process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing. Add it in Vercel under Settings, Environment Variables, then deploy again.");
  return process.env.MONGODB_URI || LOCAL_DATABASE_URI;
};
/** The name in the link, such as "store" in mongodb+srv://host/store. A link without a name uses "store". */
export const databaseName = (uri: string) => decodeURIComponent(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(uri)?.[1] ?? "store");
