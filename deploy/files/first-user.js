// Run once by setup.sh with mongosh. MongoDB lets a program on the same computer do this while there is no user yet.
const password = fs.readFileSync("/etc/store/mongo.password", "utf8").trim();
const admin = db.getSiblingDB("admin");
if (!admin.hello().setName) admin.runCommand({ replSetInitiate: { _id: "store", members: [{ _id: 0, host: "127.0.0.1:27017" }] } });
for (let i = 0; !admin.hello().isWritablePrimary; i++) {
  if (i > 300) throw new Error("MongoDB is not ready to save data.");
  sleep(200);
}
admin.createUser({ user: "store", pwd: password, roles: ["readWriteAnyDatabase", "dbAdminAnyDatabase"] });
