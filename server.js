import app from "./src/app.js";
import { PORT } from "./src/shared/config/index.js";
import { connectDB } from "./src/shared/db/db_config.js";

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

// Connexion en arrière-plan, avec nouvelles tentatives : l'API répond (503)
// pendant que la base démarre, puis fonctionne dès que la connexion est établie.
void connectDB();
