import { LinkTo } from '@ember/routing';

import type { TOC } from '@ember/component/template-only';

/** A link inside the blog, as the app's router has it (lib/links.mjs) */
export interface Route {
  route: string;
  models: string[];
  query?: Record<string, string>;
}

/** A value's text, emphasis and links (partsOf, lib/links.mjs) */
export type Part =
  | string
  | { tag: 'a'; href: string; link?: Route; children: Part[] }
  | {
      tag: 'em' | 'strong' | 'code' | 'del' | 'br' | 'sub' | 'sup';
      children: Part[];
    };

const isText = (part: Part): part is string => typeof part === 'string';
const is = (part: Part, tag: string) => !isText(part) && part.tag === tag;
const childrenOf = (part: Part) => (isText(part) ? [] : part.children);
const hrefOf = (part: Part) => linkOf(part)?.href;
const linkOf = (part: Part) =>
  !isText(part) && part.tag === 'a' ? part : undefined;

/**
 * A value of a table or a fact (lib/links.mjs): its text, emphasis and
 * links, a link inside the blog a LinkTo, to another site or a file an <a>
 */
export const Inline: TOC<{ Args: { parts: Part[] } }> = <template>
  {{~#each @parts as |part|~}}
    {{~#if (isText part)~}}
      {{part}}
    {{~else if (linkOf part)~}}
      {{~#let (linkOf part) as |link|~}}
        {{~#if link.link~}}
          <LinkTo
            @route={{link.link.route}}
            @models={{link.link.models}}
            @query={{link.link.query}}
          ><Inline @parts={{childrenOf part}} /></LinkTo>
        {{~else~}}
          <a href={{hrefOf part}}><Inline @parts={{childrenOf part}} /></a>
        {{~/if~}}
      {{~/let~}}
    {{~else if (is part "em")~}}
      <em><Inline @parts={{childrenOf part}} /></em>
    {{~else if (is part "strong")~}}
      <strong><Inline @parts={{childrenOf part}} /></strong>
    {{~else if (is part "code")~}}
      <code><Inline @parts={{childrenOf part}} /></code>
    {{~else if (is part "del")~}}
      <del><Inline @parts={{childrenOf part}} /></del>
    {{~else if (is part "sub")~}}
      <sub><Inline @parts={{childrenOf part}} /></sub>
    {{~else if (is part "sup")~}}
      <sup><Inline @parts={{childrenOf part}} /></sup>
    {{~else if (is part "br")~}}
      <br />
    {{~/if~}}
  {{~/each~}}
</template>;
