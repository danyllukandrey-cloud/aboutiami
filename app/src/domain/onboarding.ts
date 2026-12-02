/** The first message of the onboarding, the same in Telegram and in the app. */
export const onboardingOpener = (name?: string | null) =>
  `${name ? `Привіт, ${name}!` : "Привіт!"} Я твій Компаньйон. Давай за пару хвилин знайдемо твій фокус — одну головну ціль і перший крок до неї. Далі я допоможу не зійти з дороги.\n\nЩо зараз найбільше хочеться змінити або чого досягти? Пиши або надиктуй як є.`;
