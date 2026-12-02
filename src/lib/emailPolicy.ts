/** Disposable / throwaway email providers that may not be used to sign up. */
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com","tempmail.com","temp-mail.org","temp-mail.io","10minutemail.com","10minutemail.net",
  "guerrillamail.com","guerrillamail.net","guerrillamail.org","guerrillamailblock.com","sharklasers.com",
  "yopmail.com","yopmail.fr","yopmail.net","trashmail.com","trashmail.de","getnada.com","nada.email",
  "dispostable.com","maildrop.cc","throwawaymail.com","fakeinbox.com","mintemail.com","mohmal.com",
  "emailondeck.com","tempinbox.com","tempmailo.com","tempr.email","discard.email","spamgourmet.com",
  "mailnesia.com","mytemp.email","burnermail.io","moakt.com","tmail.ws","tmpmail.org","tmpmail.net",
  "minuteinbox.com","inboxkitten.com","mailcatch.com","spambox.us","getairmail.com","mailpoof.com",
  "33mail.com","anonaddy.me","emailfake.com","fakemail.net","generator.email","internxt.com",
  "luxusmail.org","mail.tm","mail.gw","mailsac.com","spam4.me","grr.la","pokemail.net","byom.de",
  "dropmail.me","10mail.org","emltmp.com","tempail.com","linshiyouxiang.net","cuvox.de","dayrep.com",
  "einrot.com","fleckens.hu","gustr.com","jourrapide.com","rhyta.com","superrito.com","teleworm.us",
  "armyspy.com","harakirimail.com","mailforspam.com","incognitomail.org","jetable.org","kasmail.com",
]);

/** Returns true when the address belongs to a known throwaway provider (incl. subdomains). */
export function isDisposableEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  if (!domain) return false;
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (DISPOSABLE_DOMAINS.has(parts.slice(i).join("."))) return true;
  }
  return false;
}
