import mongoose from "mongoose";

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/chessGame";
export const connectDB = async (): Promise<void> => {
  try {
    const connection = await mongoose.connect(MONGODB_URI);
    console.log(`MongoDb Connected : ${connection.connection.host}`);
  } catch (e) {
    console.log(`Error encountered: ${e}`);
    process.exit(1);
  }
};

mongoose.connection.on("error", (err) => {
  console.error("MongoDB connection error: ", err);
});

mongoose.connection.on("disconnected", () => {
  console.log("mongoDB Disconnected");
});
