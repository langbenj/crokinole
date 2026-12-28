# (run inside build_man) first pass: shirt and jeans split by uv
cuts = p.f
belt = bones['spine_01']['head'][1]
fy = cv[p.f][:, :, 1].mean(1)
print('clothes faces', len(p.f))
tot += prox('shirt', p, None, morph=False)[1]
