import { Router } from "express";
import { getContacts, fallbackContacts, type SiteContacts } from "../data/siteConfig";

const router = Router();

const legacyMenu = {
  logo: {
    title: "Paróquia São João Batista",
    subtitle: "Vila Guarani",
  },
  address: "Av. do Café, 688 - Vl Guarani - CEP 04311-001 - São Paulo",
  items: [
    { label: "Home", href: "/" },
    { label: "Missa Presencial", href: "/missa-presencial" },
    { label: "Acontece na Paróquia", href: "/acontece-na-paroquia" },
    { label: "Pastorais", href: "/pastorais" },
    { label: "Sacramentos", href: "/sacramentos" },
    { label: "Contato", href: "/contato" },
  ],
};

function toMenu(contacts: SiteContacts) {
  const visiblePhones = contacts.phones.filter((phone) => !phone.hidden).sort((a, b) => a.order - b.order);
  const primaryPhone = visiblePhones[0]?.number ?? "";
  return {
    logo: legacyMenu.logo,
    topBar: {
      address: legacyMenu.address,
      phone: primaryPhone,
      whatsapp: contacts.whatsapp,
    },
    items: legacyMenu.items,
    social: [
      { label: "Instagram", href: contacts.instagramUrl, icon: "instagram" },
      { label: "Facebook", href: contacts.facebookUrl, icon: "facebook" },
    ].filter((social) => social.href),
    phones: visiblePhones,
  };
}

router.get("/", async (_req, res) => {
  const contacts = (await getContacts()) ?? fallbackContacts();
  res.json(toMenu(contacts));
});

export default router;
