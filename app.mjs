import { businessPage, bindBusiness } from './business-view.mjs';

const main = document.querySelector('#contenido');
const heading = (title, subtitle) => `<div class="page-heading"><h1>${title}</h1><p>${subtitle}</p></div>`;
main.innerHTML = businessPage(heading);
bindBusiness(main);
