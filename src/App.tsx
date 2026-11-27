import { BrowserRouter } from "react-router-dom";
import { AppDataProvider } from "@/src/app/AppDataProvider";
import { AppRoutes } from "@/src/app/routes";

export default function App() {
  return (
    <BrowserRouter>
      <AppDataProvider>
        <AppRoutes />
      </AppDataProvider>
    </BrowserRouter>
  );
}
