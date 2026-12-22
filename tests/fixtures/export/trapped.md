# Document piégé

Liens : [direct](javascript:alert(1)), [majuscules](JaVaScRiPt:alert(1)),
[entité](jav&#x61;script:alert(1)), [tabulation](jav&#x09;ascript:alert(1)),
[barre oblique](javascript\:alert(1)), [données](data:text/html,<script>alert(1)</script>),
[vbscript](vbscript:msgbox(1)), [chevrons](<javascript:alert(1)>), [référence][piège],
[correct](https://exemple.org/?a=1&b=2), [ancre](#titre), [relatif](notes/page.md),
[courriel](mailto:quelquun@exemple.org), <javascript:alert(1)>, <https://exemple.org>.

[piège]: javascript:alert(1) "titre"

<script>alert("bloc")</script>

<iframe src="https://exemple.org"></iframe>

<img src="x" onerror="alert(1)">

Texte avec <span onclick="alert(1)">gestionnaire</span> et <svg onload="alert(1)"></svg>.

<!-- commentaire <script>alert(1)</script> -->

&lt;script&gt;alert("entités")&lt;/script&gt; et &#60;b&#62;

Image piégée : ![svg](piege.svg), ![javascript](javascript:alert(1)),
![données](data:image/svg+xml,%3Csvg%20onload%3D%22alert(1)%22%3E%3C%2Fsvg%3E).

Formule : $\href{javascript:alert(1)}{x}$ et $\htmlClass{a}{x}$.

```html
<script>alert("dans un bloc de code")</script>
```

```mermaid
graph TD; A["<img src=x onerror=alert(1)>"]-->B; click A "javascript:alert(1)"
```
