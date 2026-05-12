import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import ImageKit from "imagekit";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

const imagekit = new ImageKit({
  publicKey: "public_H66C8ZvLPR51BZQH5VFwzRqpmJw=",
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY || "",
  urlEndpoint: "https://ik.imagekit.io/2xdjm6xgbr",
});

app.use(express.json());

// ImageKit Auth Route
app.get("/api/imagekit-auth", (req, res) => {
  const result = imagekit.getAuthenticationParameters();
  res.json(result);
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
