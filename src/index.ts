import cors from "cors";
import express from "express";
import fs from "fs";
import https from "https";

import { port, nodeEnv } from "./configs/constants";
import { isAuth } from "./middlewares/isAuth.middleware";
import {
  analyticsRouter,
  authRouter,
  imageRouter,
  tradeRouter,
  userRouter,
  cmcRouter,
  groupRouter,
  impersonationRouter,
  volumeRouter,
  dominanceRouter,
  groupChartRouter,
  usersChartRouter,
  abstractXpRouter,
  abstractXpDataLinkRouter,
  referralRouter,
} from "./routes";

const PORT: number = parseInt(port, 10);

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

app.use("/api/auth", authRouter);
app.use("/api/analytics", isAuth, analyticsRouter);
app.use("/api/users", isAuth, userRouter);
app.use("/api/trades", isAuth, tradeRouter);
app.use("/api/pnl", imageRouter);
app.use("/api/supply", cmcRouter);
app.use("/api/group", isAuth, groupRouter);
app.use("/api/impersonation", isAuth, impersonationRouter);
app.use("/api/volume", isAuth, volumeRouter);
app.use("/api/dominance", isAuth, dominanceRouter);
app.use("/api/groupchart", isAuth, groupChartRouter);
app.use("/api/userschart", isAuth, usersChartRouter);
app.use("/api/abstract_xp", isAuth, abstractXpRouter);
app.use("/api/referral", isAuth, referralRouter);
app.use("/api/abstract_xp_link", abstractXpDataLinkRouter);
if (nodeEnv === "development") {
  app.listen(PORT, () => {
    console.log(`Listening on port: ${PORT}`);
  });
} else {
  const baseSSL = "/etc/letsencrypt/live/3-126-51-21.nip.io";
  const privateKey = fs.readFileSync(baseSSL + "/privkey.pem", "utf8");
  const certificate = fs.readFileSync(baseSSL + "/fullchain.pem", "utf8");

  const credentials = { key: privateKey, cert: certificate };

  const httpsServer = https.createServer(credentials, app);

  httpsServer.listen(PORT, () => {
    console.log(`Listening on port: ${PORT}`);
  });
}
