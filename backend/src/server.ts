import "dotenv/config";
import app from "./app";
import { paperStore } from "./store/paper.store";

const PORT = Number(process.env.PORT) || 3000;

paperStore.init();

app.listen(PORT, () => {
  console.log("Server running on http://localhost:" + PORT);
});
