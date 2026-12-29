import mongoose from 'mongoose';

// Exécute `work(session)` dans une transaction MongoDB : tout est enregistré,
// ou rien. `withTransaction` rejoue `work` en cas de conflit d'écriture
// (deux requêtes sur le même document) : les documents modifiés doivent donc
// être chargés à l'intérieur de `work`.
export const runInTransaction = async (work) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};
