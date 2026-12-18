import { app } from './index';

const port = Number(process.env.PORT || 4000);
app.listen(port, () => {
  console.log(`ChitFlow Pro API listening on http://localhost:${port}`);
});
