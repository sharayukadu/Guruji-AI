# Voice listening checklist (needs a human — 15 minutes)

Run `python -m scripts.smoke_test_ai`, then open the six files in `smoke_output/` and tick each box.

| File | Clear? | Natural pronunciation? | Pleasant for a child/teen? | Keep? |
|---|---|---|---|---|
| en_aria.wav (English) | ☐ | ☐ | ☐ | ☐ |
| en_dev.wav (English) | ☐ | ☐ | ☐ | ☐ |
| hi_meera.wav (Hindi) | ☐ | ☐ | ☐ | ☐ |
| hi_arjun.wav (Hindi) | ☐ | ☐ | ☐ | ☐ |
| mr_gauri.wav (Marathi) | ☐ | ☐ | ☐ | ☐ |
| mr_sahil.wav (Marathi) | ☐ | ☐ | ☐ | ☐ |

Also check in the live call (Phase 3 UI, or smoke test): Hinglish and Marathi-English mixing, interruption, 5-minute stability.
If a voice sounds poor in its language, swap its `provider_voice` in `app/catalog.py` (30 Gemini voices exist: Zephyr, Puck, Charon, Kore, Fenrir, Leda, Orus, Aoede, Callirrhoe, Autonoe, Enceladus, Iapetus, Umbriel, Algieba, Despina, Erinome, Algenib, Rasalgethi, Laomedeia, Achernar, Alnilam, Schedar, Gacrux, Pulcherrima, Achird, Zubenelgenubi, Vindemiatrix, Sadachbia, Sadaltager, Sulafat) and re-run. The shipped pairing is PROVISIONAL.
