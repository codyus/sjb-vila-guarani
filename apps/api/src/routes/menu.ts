/**
 * Menu de navegação e dados do cabeçalho/topo (endereço, telefone, redes
 * sociais). Não vem do scraping (o layout de menu é fixo), então fica
 * modelado diretamente aqui como a fonte de verdade do back-end.
 */
import { Router } from "express";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    logo: {
      title: "Paróquia São João Batista",
      subtitle: "Vila Guarani",
    },
    topBar: {
      address: "Av. do Café, 688 - Vl Guarani - CEP 04311-001 - São Paulo",
      phone: "(11) 2275-4651",
      whatsapp: "11-99166-5132",
    },
    items: [
      { label: "Home", href: "/" },
      { label: "Missa Presencial", href: "/missa-presencial" },
      { label: "Acontece na Paróquia", href: "/acontece-na-paroquia" },
      { label: "Pastorais", href: "/pastorais" },
      { label: "Contato", href: "/contato" },
    ],
    social: [
      { label: "Instagram", href: "https://www.instagram.com/saojoaobatistavilaguarani/", icon: "instagram" },
      { label: "Facebook", href: "https://www.facebook.com/Par%C3%B3quia-S%C3%A3o-Jo%C3%A3o-Batista-da-Vila-Guarani-260455654400210/", icon: "facebook" },
    ],
  });
});

export default router;
