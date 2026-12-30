export type HomeAd = {
  id: string; title: string; description: string; href: string; action: string;
  network?: boolean;
} & ({ logo: string } | { logo?: never; cardBrand: string; cardLabel: string });

export const homeAds: readonly HomeAd[] = [
  {
    id: "iproyal",
    title: "IPRoyal 静态住宅 IP",
    description: "查看 ISP 代理套餐与可选地区。通过此链接购买，本站可能获得佣金。",
    href: "https://iproyal.cn/?r=1718239",
    action: "查看套餐",
    logo: "/ad-icons/iproyal.webp",
    network: true,
  },
];
