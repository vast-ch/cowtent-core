import { PortalTarget } from 'frontile/overlays';
import { pageTitle } from 'ember-page-title';

import site from 'virtual:blog-site';

import { SearchDialog } from '../components/search.gts';
import { ThemeLayout } from '../components/themed.gts';

/**
 * Every page in the layout of the theme (app/themes/<theme>/layout.gts),
 * the search over it
 */
<template>
  {{pageTitle site.title separator=" - "}}

  <ThemeLayout>{{outlet}}</ThemeLayout>

  <SearchDialog />

  {{! The search's box wider than Frontile's, room for a bit of a story }}
  <PortalTarget
    class="relative z-40 [&_[data-component=command-dialog]]:max-w-2xl"
  />
</template>
