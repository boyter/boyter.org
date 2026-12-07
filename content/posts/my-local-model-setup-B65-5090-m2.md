---
title: My local model setup, Intel Arc B65, Nvidia 5090 and M2 Mini
date: 2026-12-07
---

A post I made on [X about using Qwen4-35B-A3B on a M2 Mac Mini](https://x.com/boyter/status/2129468214321262706) got a reasonable amount of attention and private questions asking how I have everything setup, so I thought I'd turn it into a blog post I could direct people towards. Note I am tweaking this all the time, and the local LLM space moves quickly so a lot might be out of date by the time you read it, but at time of writing it is true and correct. Loosely inspired by [this post](https://lws.io/blog/my-local-model-setup/).

I run local models on two machines. My desktop [which I wrote about previously](https://boyter.org/posts/replacing-my-old-desktop/) with an RTX 5090 and an Intel Arc Pro B65, and a base M2 Mac mini with 16 GB. Between them they handle Hermes, coding, planning, and the kids' experiments with pico-8.

Here is the stack:

- **Qwen4-35B-A3B** - Runs on both machines. How this works on the Mac will be covered later.
- **Qwen3.8-Flash-Next 125B (IQ3_S)** - the big one, for planning and real coding work on the 5090.
- **Looped Qwen3.8-27B** - a reviewer on the 5090/Arc when I want a second opinion with different weights.
- **Engines:** [Strata](https://github.com/Niko1221/Strata/) for the 5090, [xe-serve](https://xecores.com/xe-serve) for the Arc, and llama.cpp on the Mac.
- **Hermes Agent** on the Mac mini, behind a small Go router.
- **Tailscale** connecting all of it.

Hermes runs on the Mac and I talk to it over Signal, or via the browser. On the desktop I use pi and opencode as coding agents. Recently I have been all in on pi though.

## Why even bother?

- **Privacy.** I was never comfortable giving external LLMs access to things like my email. I can also offer this to some customers I work with, and I can still be productive when everyone else is hitting token limits or outages. In effect a lifeboat to keep me going while everyone else sinks.
- **The power is free.** I have solar with a battery, so in effect tokens are free to generate.
- **No silent model swaps.** The model I tested last week is the model I'm running this week. I can know the quirks and how to work around them.
- **It's fun!** LLMs make managing machines a hell of a lot easier these days, and running them lets you tinker with the bleeding edge. Having an LLM to help admin my Linux box is a massive advantage.

It also saves a considerable amount of time. One example I'm happy to discuss.

This relates to Hermes specifically. I had organized a family holiday, however I booked flights separately to save on costs. Then the hotel cancelled and I had to rebook. Also one of the tickets had a typo on the name. Then you add in hotel transfers, money changes, packing lists... it was a mess of information spread across 2 email inboxes. I tasked my M2 Mini Hermes box to sort it out. Its job was to organize everything in a single place. The result is a package I can print out with every bit of information I need, and I can access it remotely.

It's so good that I handed my phone to my eldest child and had them ask questions about the plan over Signal much to their delight. They quickly added some things they would like to do while interrogating it for the plans.

## The Intel Arc B65

The B65 was a purchase I made in August 2026. I have two reasons for having done so. While I have the 5090 to run models, it totally kneecaps the system while being used making it hard to do other work. The other is when they released the B65 it had the best price to VRAM ratio on the market. I was also aware that the prices were about to increase so I promptly ordered one. Thankfully I did it when I did, as the price increased 25% the next week.

It provides a great deal of flexibility for me now. I can park a model on it, and use it to check the other, or use it while calling out to the 5090 to do other things such as whisper, blender and such.

As with the 5090 and CPU I power limited it to 150W from the default 200W which seems to be the sweet spot. There is no noticeable performance loss but there is a 25% reduction in heat and noise, which given it has a blower fan is important to me.

## The Desktop

The desktop is exclusively mine to use. It's a workstation and why I put a 5090 in it to begin with.

- RTX 5090 runs 3.8 Flash on Strata when I'm planning or doing harder jobs that need more "knowledge", or Qwen4 on Strata when I want raw speed. It's also the card for ComfyUI, whisper and other GPU jobs. It does push the 5090 though, throwing a lot of heat into the room, and occasionally causing the fans to ramp up.
- Arc B65 runs Qwen4 using xe-serve. Reasonably fast, and quiet enough that I can leave it working at all times and not notice it.

I have a custom launcher (`./stack`) that starts and stops whatever I want on either card, and points pi and opencode at whatever is running. The launcher is styled to look like the DOS QBasic UI for a little nostalgia.

The Arc runs 35B at a 4-bit quant and 8-bit for the KV cache.

As for the 5090...

Qwen3.8-Flash-Next 125B IQ3_S is the main model I use on it. Strata keeps the hot experts on the 5090 and the rest in the desktop's 96 GB of RAM. 35B runs on it as well, although I usually work with 2 different models to get different weights, and hopefully catch gaps in each one. I also keep around a Looped Qwen3.8-27B which is just 27B with a small adapter that re-runs part of the 27B. It makes a good reviewer that I sometimes swap onto either the 5090 or the Arc, although I am finding 35B works better for this.

## M2 Mac Mini

The Mac mini has been my plex/file/random server. I bought it a while ago refurbished. It's almost the base model with 256 GB SSD and 16 GB RAM. For a long time I had wanted to run things on it, but the RAM was always a problem. I'll go over how I overcame that in a moment. The mini runs Hermes in a container, along with a small model router which points at different models I have running and counts the token usage for my own reference.

I have it doing a lot of jobs for me. Morning briefs, some email sorting, research jobs, reminders, calendars, maps, etc. Over the last 5 days it has processed over 80 million input tokens with 2 million output tokens. Accessible over Signal, it's a great place to store things I need on the go. I expect that 80 million input value to grow considerably as I add more jobs to it.

## Making the Model Fit

Standard rule is you need to store the model in memory and if you compress a model too much it gets dumb. Neither has been totally true for a while now. Strata for example streams weights onto the GPU as needed and people have observed models below 4-bit not losing too much capability.

Qwen4-35B-A3B is the new hotness from Alibaba. 35B total params with 3B active per token. It also has an 11.5 GB n-gram lookup
table alongside the transformer. Since that can be read off the SSD directly you get over 50B params in a model that uses a lot less RAM than expected.

For the Mac I used a "1-bit" model.

- unsloth's UD-IQ1_M quant is 1.75 bits per weight, so the transformer is only ~10.8 GB
- the n-gram table is still 4-bit in the download
- 10 of its layers are full attention, the rest are linear, so the KV cache is very small with 160K context at a 4-bit quant being ~1.25 GB

I raised the GPU limit of the Mac `sudo sysctl iogpu.wired_limit_mb=13312` and the model fits and works surprisingly well. I don't use it for code, only for tool calls and handling everything I want from Hermes. Still more testing needed, but this is far more effective than I would have thought.

As a result a 35B model runs an agent on a base M2. I didn't believe it possible either till I tried it. It also works. The holiday trip example was a complex multi-step job it was able to perform with no major guidance from myself and no model issues while doing it either.

## Performance

All Qwen4-35B-A3B for reference. Strata with 3.8 Flash has similar performance from memory but I didn't check.

| | Mac mini M2 16 GB | Arc Pro B65 | RTX 5090 |
|---|---:|---:|---:|
| engine | llama.cpp | xe-serve | Strata |
| quant | UD-IQ1_M (1-bit) | XeBit4.9 (4-bit) | UD-Q4_K_XL (4-bit) |
| context | 160K | 360K | 262K |
| prompt processing | ~190 t/s | ~2,200-2,800 t/s | ~8,900 t/s |
| generation | ~24 t/s | 122-145 t/s | 325-360 t/s |
| follow-up turn | 0.4-7 s | 1-2.5 s | ~0.1 s |

Note I get slightly less context on the 5090 because it also drives the display and as such needs some VRAM reserved for that.

llama.cpp on the same Arc does ~1,100 t/s prompt and 34-52 t/s generation. Switching the Arc to an engine written for Intel's cards tripled its speed on the same model for generation and doubled its prompt processing.

The Mac, which is the slowest by a large margin, on its first night as Hermes' only model served 341 requests without a single failure. It nailed every job I had thrown at it, including jobs that the previous model failed on. MiniCPM5 was that model, and while good, it is not as effective as the 1-bit 35B.

I should note that some other models and engines go faster than these. However I prioritize engines with prefix caching so only new content gets processed, and I prioritize models that are fast but useful. It's for this reason the Mac feels acceptable to use. Even 300 t/s decode feels slow if your prefix cache isn't working, unless you have a stupidly fast prefill to compensate. I have run DeepSeek Flash on my desktop, which did have much lower prefill and decode, but I don't know if the lower performance is worth the marginal increase in capability.

I guess my theory is, doing it right once is good, but if you can do it 1000 times wrong very quickly perhaps you get there faster anyway?

## The network

I'm new to Tailscale, as I didn't want to use Google or another SSO provider, but I also didn't want to setup my own. I finally relented and have started using it via Google, because I just wanted something that worked. I may revisit this later but it's fine for now. It's a very impressive bit of software and I wish I had used it earlier. I disabled port forwarding from my router as a result which given all the encryption discussion recently is probably a good plan.

## Closing out

When I first started with Hermes it needed a model on a 32 GB GPU. Today it's running on a 16 GB Mac mini I had lying around, leaving my desktop free to do other more complex work.

The difference wasn't new hardware, and believe me I was eyeing off a 64 GB Mac Mini upgrade or a 128 GB Studio trying to get it working. It was just better software and a newer model. Seems to be the pattern every day in local LLMs. I update the software and get 5-15% improved performance.

Anyway that's my setup. If you have been hesitant to try a 1-bit model previously, I suggest you try it again using Qwen4-35B-A3B. It might not be a coding powerhouse at that level, but it makes a damned good robot.
