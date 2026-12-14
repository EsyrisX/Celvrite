# Mise en forme d'une ponctuation collée à un mot

Cas de la phase 3 : mettre en italique le seul « . » de « entier. » en mode
formaté. Milkdown écrit la lettre précédente en entité pour que l'italique reste
valide en CommonMark (sinon `entier*.*` ne serait pas de l'italique).

Un nombre entie&#x72;*.*

Gras sur la seule virgule : mo&#x74;**,** et la suite.

Cas sans difficulté (ponctuation précédée d'une espace) : un point *.* isolé.
