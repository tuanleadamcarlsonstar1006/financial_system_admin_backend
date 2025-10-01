import * as dotenv from "dotenv";
dotenv.config();

const port: string = process.env.PORT || "8080";
const clientId = process.env.G_CLIENT_ID;
const clientSecret = process.env.G_CLIENT_SECRET;
const nodeEnv = process.env.NODE_ENV;

export { port, clientId, clientSecret, nodeEnv };
export const DELETE_USER_PERMISSION_LIST = ["xxx", "xxx"];
