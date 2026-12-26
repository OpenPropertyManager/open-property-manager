/** Where this copy of the project lives. Change it when you fork. */
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/open-property-manager/open-property-manager";
/** Where a property manager can ask you for help, for example your own contact page. Without it the website offers no help. */
export const HELP_URL = process.env.NEXT_PUBLIC_HELP_URL;
/** True in the static build for GitHub Pages: there is no server to ask anything. */
export const STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === "1";
