#!/bin/sh
# Rebuilds the recorded voices. Needs: apt install libttspico-utils flite ffmpeg
set -e
cd "$(dirname "$0")/../public/voice"; T=$(mktemp -d)
pico2wave -l en-GB -w $T/call.wav "<speed level='82'><pitch level='78'>Check the reservation. <break time='700ms'/> They gave you the wrong night.</pitch></speed>"
pico2wave -l en-GB -w $T/desk.wav "<speed level='92'><pitch level='88'>Front desk. <break time='500ms'/> Welcome back. <break time='700ms'/> Your room is ready. <break time='900ms'/> Room six fourteen.</pitch></speed>"
flite -voice rms --setf duration_stretch=1.18 --setf int_f0_target_mean=88 -o $T/tape.wav -t "If you are hearing this, it worked. Or it did not, and you are me again. I stayed in this room. I got out. And then I woke up in it. The clock. The mirror. The paintings. I left them for you, because I know how you think. The door will take your card now. Go. And listen to me. Whatever you do, do not trust the number on the next door."
PHONE="highpass=f=380,lowpass=f=2900,acompressor=threshold=-22dB:ratio=6,volume=2"
ffmpeg -y -v error -i $T/call.wav -f lavfi -i anoisesrc=c=pink:a=0.02 -filter_complex "[0]asetrate=16000*0.86,aresample=32000,adelay=900,apad=pad_dur=1.0,$PHONE,aecho=0.8:0.5:60|110:0.25|0.15[a];[1]$PHONE,volume=0.5[b];[a][b]amix=duration=first:normalize=0,loudnorm=I=-17:TP=-2,aresample=32000" -ac 1 -b:a 64k call.mp3
ffmpeg -y -v error -i $T/desk.wav -f lavfi -i anoisesrc=c=pink:a=0.02 -filter_complex "[0]asetrate=16000*0.9,aresample=32000,adelay=900,apad=pad_dur=1.0,$PHONE,aecho=0.8:0.5:60|110:0.25|0.15[a];[1]$PHONE,volume=0.5[b];[a][b]amix=duration=first:normalize=0,loudnorm=I=-17:TP=-2,aresample=32000" -ac 1 -b:a 64k desk.mp3
ffmpeg -y -v error -i $T/tape.wav -f lavfi -i anoisesrc=c=pink:a=0.03 -filter_complex "[0]aresample=32000,adelay=1200,apad=pad_dur=1.2,vibrato=f=0.7:d=0.12,highpass=f=140,lowpass=f=4600,acompressor=threshold=-20dB:ratio=5,volume=1.8,aecho=0.8:0.4:35|70:0.2|0.12[a];[1]lowpass=f=5000,volume=0.7[b];[a][b]amix=duration=first:normalize=0,loudnorm=I=-17:TP=-2,aresample=32000" -ac 1 -b:a 64k tape.mp3
rm -r "$T"
